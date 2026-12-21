import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "ds-sync.mjs")

function runCli(args, cwd) {
  try {
    const stdout = execFileSync(process.execPath, [SCRIPT, ...args], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    })
    return { status: 0, stdout, stderr: "" }
  } catch (err) {
    return {
      status: err.status ?? 1,
      stdout: err.stdout?.toString() ?? "",
      stderr: err.stderr?.toString() ?? ""
    }
  }
}

test("init -> validate -> apply -> idempotent re-apply + shadcn registry + cdn", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ds-sync-test-"))
  try {
    const initRes = runCli(["init", "--project", "rocket-demo"], dir)
    assert.equal(initRes.status, 0, initRes.stderr)

    const valRes = runCli(["validate", "--ds", ".agents/ui/design-system.json"], dir)
    assert.equal(valRes.status, 0, valRes.stdout || valRes.stderr)
    const valJson = JSON.parse(valRes.stdout)
    assert.equal(valJson.valid, true)
    assert.ok(valJson.contrastChecks.length >= 16)
    assert.ok(valJson.contrastChecks.every((c) => c.pass))
    assert.ok(valJson.derived.allowedZIndex.includes("z-modal"))

    const applyRes = runCli(["apply", "--ds", ".agents/ui/design-system.json", "--emit-registry"], dir)
    assert.equal(applyRes.status, 0, applyRes.stdout || applyRes.stderr)
    const applyJson = JSON.parse(applyRes.stdout)
    assert.equal(applyJson.applied, true)
    assert.equal(applyJson.cssEntry.action, "created")
    assert.equal(applyJson.registryTheme.type, "registry:theme")

    const tokensCss = fs.readFileSync(path.join(dir, "src/styles/tokens.css"), "utf8")
    assert.match(tokensCss, /@theme inline \{/)
    assert.match(tokensCss, /--color-background: var\(--background\);/)
    assert.match(tokensCss, /@utility z-modal \{/)
    assert.match(tokensCss, /prefers-reduced-motion: reduce/)

    const globalsCss = fs.readFileSync(path.join(dir, "src/styles/globals.css"), "utf8")
    assert.match(globalsCss, /@import "\.\/tokens\.css";/)

    const regJson = JSON.parse(fs.readFileSync(path.join(dir, ".agents/ui/registry-theme.json"), "utf8"))
    assert.equal(regJson.type, "registry:theme")
    assert.ok(regJson.cssVars.light.background.startsWith("oklch("))
    assert.ok(regJson.cssVars.dark.background.startsWith("oklch("))

    // Idempotent second apply
    const applyAgain = runCli(["apply", "--ds", ".agents/ui/design-system.json"], dir)
    assert.equal(applyAgain.status, 0)
    assert.equal(JSON.parse(applyAgain.stdout).cssEntry.action, "unchanged")

    // Self-contained CDN CSS
    const cdnRes = runCli(["cdn", "--ds", ".agents/ui/design-system.json"], dir)
    assert.equal(cdnRes.status, 0)
    const cdnJson = JSON.parse(cdnRes.stdout)
    assert.match(cdnJson.css, /--background: oklch\(/)
    assert.doesNotMatch(cdnJson.css, /--ref-color-/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test("rejects failing WCAG AA contrast and refuses to write broken CSS", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ds-sync-contrast-"))
  try {
    runCli(["init", "--project", "bad-contrast"], dir)
    const dtcgPath = path.join(dir, ".agents/ui/tokens.dtcg.json")
    const dtcg = JSON.parse(fs.readFileSync(dtcgPath, "utf8"))
    dtcg.sys.color["muted-foreground"].$value = "oklch(0.90 0.004 247)"
    fs.writeFileSync(dtcgPath, JSON.stringify(dtcg, null, 2))

    const applyRes = runCli(["apply", "--ds", ".agents/ui/design-system.json"], dir)
    assert.equal(applyRes.status, 1)
    const body = JSON.parse(applyRes.stdout)
    assert.equal(body.applied, false)
    assert.ok(body.errors.some((e) => e.includes("Contrast fail (light)")))
    assert.equal(fs.existsSync(path.join(dir, "src/styles/tokens.css")), false)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test("detects circular aliases, unknown contract uses, and L3 rule-of-2 warnings", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ds-sync-graph-"))
  try {
    runCli(["init", "--project", "graph-check"], dir)
    const dtcgPath = path.join(dir, ".agents/ui/tokens.dtcg.json")
    const dsPath = path.join(dir, ".agents/ui/design-system.json")

    const dtcg = JSON.parse(fs.readFileSync(dtcgPath, "utf8"))
    dtcg.sys.color.background.$value = "{sys.color.foreground}"
    dtcg.sys.color.foreground.$value = "{sys.color.background}"
    fs.writeFileSync(dtcgPath, JSON.stringify(dtcg, null, 2))

    const ds = JSON.parse(fs.readFileSync(dsPath, "utf8"))
    ds.contracts.push({
      id: "SingleScreenCard",
      layer: "L3",
      path: "src/blocks/single-card.ts",
      uses: ["GhostPrimitive"],
      consumers: ["OnlyOneScreen"],
      slots: ["title"]
    })
    fs.writeFileSync(dsPath, JSON.stringify(ds, null, 2))

    const valRes = runCli(["validate", "--ds", ".agents/ui/design-system.json"], dir)
    assert.equal(valRes.status, 1)
    const body = JSON.parse(valRes.stdout)
    assert.ok(body.errors.some((e) => e.includes("Circular token alias")))
    assert.ok(body.errors.some((e) => e.includes("GhostPrimitive")))
    assert.ok(body.warnings.some((w) => w.includes("fewer than 2 consumers")))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test("rejects outdated schemaVersion 1.0 manifests", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ds-sync-v1-reject-"))
  try {
    runCli(["init", "--project", "legacy-check"], dir)
    const dsPath = path.join(dir, ".agents/ui/design-system.json")
    const ds = JSON.parse(fs.readFileSync(dsPath, "utf8"))
    ds.schemaVersion = "1.0"
    fs.writeFileSync(dsPath, JSON.stringify(ds, null, 2))

    const valRes = runCli(["validate", "--ds", ".agents/ui/design-system.json"], dir)
    assert.equal(valRes.status, 1)
    const body = JSON.parse(valRes.stdout)
    assert.equal(body.valid, false)
    assert.ok(body.errors.some((e) => e.includes('schemaVersion must be "2.0"')))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
