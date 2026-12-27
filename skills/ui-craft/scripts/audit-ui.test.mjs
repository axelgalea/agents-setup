import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "audit-ui.mjs")

function runCli(args, cwd) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"]
  })
  return { status: status ?? 1, stdout: stdout ?? "", stderr: stderr ?? "" }
}

function withFixture(files, fn) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "audit-ui-test-")))
  try {
    for (const [rel, content] of Object.entries(files)) {
      const full = path.join(dir, rel)
      fs.mkdirSync(path.dirname(full), { recursive: true })
      fs.writeFileSync(full, content)
    }
    return fn(dir)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

test("passes clean code, ignores theme CSS, and honors HTML exceptions", () => {
  withFixture(
    {
      "src/styles/theme.css": ":root { --primary: #3b82f6; --h: 100vh; }\n",
      "src/ui/button.ts": [
        'export const btn = h.button.class("bg-primary min-h-dvh").children("Save invoice")',
        'export const link = h.a.href("#abc").target("_blank").rel("noopener").children("Docs")',
        'export const load = (client) => client.fetch("1")'
      ].join("\n"),
      "src/preview.html": [
        '<style type="text/tailwindcss">:root { --primary: #3b82f6; }</style>',
        '<a href="#fff" rel="noopener" target="_blank">Top</a>',
        '<script type="module">BrowserHost.mount(document.getElementById("app"))</script>'
      ].join("\n")
    },
    (dir) => {
      const res = runCli(["src"], dir)
      assert.equal(res.status, 0, res.stderr || res.stdout)
      assert.equal(res.stderr, "")
      assert.deepEqual(JSON.parse(res.stdout), { filesScanned: 2, errors: 0, warnings: 0, findings: [] })

      const cssOnly = runCli(["src/styles/theme.css"], dir)
      assert.equal(cssOnly.status, 0, cssOnly.stderr)
      assert.equal(JSON.parse(cssOnly.stdout).filesScanned, 0)
    }
  )
})

test("flags all error rules without echoing line secrets, and exits 0 on warnings alone", () => {
  withFixture(
    {
      "src/dirty.ts": [
        'const color = "#3b82f6"',
        'const cls = "bg-blue-500 z-[999] min-h-screen"',
        'const el = document.querySelector("#app")',
        'const res = fetch("/api", { headers: { Authorization: "Bearer super-secret-token" } })',
        'const link = { target: "_blank" }',
        'const cta = h.button.children("Submit")'
      ].join("\n"),
      "src/viewport.html": "<style>body { min-height: 100vh; color: #abcdef; }</style>\n",
      "src/warn.ts": 'export const cta = h.button.children("Click here")\n'
    },
    (dir) => {
      const dirty = runCli(["src/dirty.ts", "src/viewport.html"], dir)
      assert.equal(dirty.status, 1)
      assert.equal(dirty.stderr, "")
      assert.equal(dirty.stdout.includes("super-secret-token"), false)
      const report = JSON.parse(dirty.stdout)
      assert.equal(report.filesScanned, 2)
      assert.equal(report.errors, 8)
      assert.equal(report.warnings, 1)

      const rules = new Set(report.findings.map((f) => `${f.rule}:${f.severity}`))
      for (const expected of [
        "raw-color-hex:error", "raw-tailwind-palette:error", "arbitrary-z-index:error",
        "viewport-100vh:error", "dom-query-escape:error", "direct-io-in-ui:error",
        "target-blank-noopener:error", "generic-cta-copy:warning"
      ]) {
        assert.ok(rules.has(expected), `missing ${expected}`)
      }
      assert.equal(report.findings.some((f) => f.file === "src/viewport.html" && f.rule === "raw-color-hex"), false)

      const warnOnly = runCli(["src/warn.ts"], dir)
      assert.equal(warnOnly.status, 0, warnOnly.stderr)
      assert.equal(JSON.parse(warnOnly.stdout).warnings, 1)
    }
  )
})

test("deduplicates targets and ignores generated or vendor directories", () => {
  withFixture(
    {
      "src/a.ts": 'export const a = "bg-primary"\n',
      "src/b.ts": 'export const b = "text-foreground"\n',
      "src/node_modules/pkg/bad.js": 'export const x = "#ff0000"\n',
      "src/dist/bundle.js": 'export const y = "bg-red-500"\n',
      "src/vendor/lib.js": 'export const z = localStorage.getItem("k")\n'
    },
    (dir) => {
      const res = runCli(["src/a.ts", "src", "src/b.ts"], dir)
      assert.equal(res.status, 0, res.stderr || res.stdout)
      assert.deepEqual(JSON.parse(res.stdout), { filesScanned: 2, errors: 0, warnings: 0, findings: [] })
    }
  )
})

test("rejects missing target, unknown options, and nonexistent targets with status 2", () => {
  withFixture({}, (dir) => {
    for (const [args, pattern] of [
      [[], /Usage:/],
      [["--unknown", "src"], /Unknown option: --unknown/],
      [["-x"], /Unknown option: -x/],
      [["does-not-exist.ts"], /Target not found/]
    ]) {
      const res = runCli(args, dir)
      assert.equal(res.status, 2)
      assert.equal(res.stdout, "")
      assert.match(res.stderr, pattern)
    }
  })
})

test("skips symlinks in directories and refuses explicit symlink targets or parents", () => {
  withFixture(
    {
      "src/clean.ts": 'export const ok = "bg-primary"\n',
      "outside/bad.ts": 'export const bad = "#ff0000"\n'
    },
    (dir) => {
      fs.symlinkSync(path.join(dir, "outside/bad.ts"), path.join(dir, "src/linked.ts"))
      fs.symlinkSync(path.join(dir, "outside"), path.join(dir, "src/linked-dir"))

      const dirScan = runCli(["src"], dir)
      assert.equal(dirScan.status, 0, dirScan.stdout)
      assert.deepEqual(JSON.parse(dirScan.stdout), { filesScanned: 1, errors: 0, warnings: 0, findings: [] })
      assert.match(dirScan.stderr, /Skipped symlink: src\/linked\.ts/)
      assert.match(dirScan.stderr, /Skipped symlink: src\/linked-dir/)
      assert.equal(dirScan.stderr.includes("#ff0000"), false)

      for (const target of ["src/linked.ts", "src/linked-dir/bad.ts", "src/linked-dir/../clean.ts"]) {
        const res = runCli([target], dir)
        assert.equal(res.status, 2)
        assert.equal(res.stdout, "")
        assert.match(res.stderr, /Refused symlink path/)
      }
    }
  )
})
