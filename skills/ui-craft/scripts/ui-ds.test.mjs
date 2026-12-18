import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "ui-ds.mjs")

function runCli(args, cwd) {
  try {
    const stdout = execFileSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
    return { status: 0, stdout, stderr: "" }
  } catch (err) {
    return {
      status: err.status ?? 1,
      stdout: err.stdout?.toString() ?? "",
      stderr: err.stderr?.toString() ?? ""
    }
  }
}

function makeFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ui-ds-test-"))
  fs.mkdirSync(path.join(dir, ".agents/ui"), { recursive: true })
  fs.mkdirSync(path.join(dir, "src/styles"), { recursive: true })
  fs.mkdirSync(path.join(dir, "src/lib/formatters"), { recursive: true })
  fs.mkdirSync(path.join(dir, "src/ui"), { recursive: true })
  fs.mkdirSync(path.join(dir, "src/patterns"), { recursive: true })
  fs.mkdirSync(path.join(dir, "src/blocks"), { recursive: true })
  fs.mkdirSync(path.join(dir, "src/screens"), { recursive: true })

  const ds = {
    schemaVersion: "1.0",
    project: "demo-app",
    targetBinding: "web-effect-ui",
    theme: {
      darkSelector: '[data-mode="dark"]',
      archetypeDefault: "app-workflow",
      semanticTokens: ["bg-background", "bg-card", "text-foreground", "bg-brand"],
      allowedZIndex: ["z-base", "z-modal"]
    },
    paths: {
      tokensFile: "src/styles/tokens.css",
      formattersDir: "src/lib/formatters",
      primitivesDir: "src/ui",
      patternsDir: "src/patterns",
      domainBlocksDir: "src/blocks",
      screensDir: "src/screens",
      uiAddCommand: ["pnpm", "ui:add"]
    },
    primitives: ["Button", "Dialog"],
    glossary: [{ canonical: "Oficio", forbidden: ["Ticket"] }],
    multiScope: {
      enabled: true,
      scopeNoun: "Cuerpo",
      contextBanner: "ScopeLockBanner",
      roleCue: "HeaderRoleBadge",
      highStakesFlows: ["sign-oficio"]
    },
    archetypes: {
      "list-catalog": { layout: "PageHeader + DataTable", urlState: ["q", "page"] }
    },
    contracts: [
      {
        id: "OficioCard",
        layer: "L3",
        path: "src/blocks/oficio-card.ts",
        slots: ["title", "badges"],
        variants: ["compact"],
        invariants: ["No mutations"],
        nonResponsibilities: ["Routing"]
      }
    ]
  }

  fs.writeFileSync(path.join(dir, ".agents/ui/design-system.json"), JSON.stringify(ds, null, 2))
  fs.writeFileSync(path.join(dir, "src/styles/tokens.css"), ":root { --background: #f8fafc; }\n")
  fs.writeFileSync(path.join(dir, "src/lib/formatters/money.ts"), "export const fmt = (n: number) => new Intl.NumberFormat('es-CL').format(n)\n")
  fs.writeFileSync(path.join(dir, "src/ui/button.ts"), 'import { Html } from "effect/ui/html"\nexport const Btn = (h: Html.H) => h.button.class("bg-brand").children("Save item")\n')
  return dir
}

test("validate, prefix, and slice emit clean JSON", () => {
  const dir = makeFixture()
  try {
    const val = runCli(["validate", "--ds", ".agents/ui/design-system.json"], dir)
    assert.equal(val.status, 0)
    assert.equal(JSON.parse(val.stdout).valid, true)

    const pref = runCli(["prefix", "--ds", ".agents/ui/design-system.json"], dir)
    assert.equal(pref.status, 0)
    const prefJson = JSON.parse(pref.stdout)
    assert.match(prefJson.prefix, /\[UI STATIC PREFIX/)
    assert.match(prefJson.prefix, /ScopeLockBanner/)

    const sl = runCli(["slice", "--ds", ".agents/ui/design-system.json", "--archetype", "list-catalog", "--blocks", "OficioCard"], dir)
    assert.equal(sl.status, 0)
    const slJson = JSON.parse(sl.stdout)
    assert.deepEqual(slJson.contractsMatched, ["OficioCard"])
    assert.match(slJson.upstreamContracts, /Archetype \(list-catalog\)/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test("audit passes clean L0a/L0b/L1 files and catches violations in L4/L1", () => {
  const dir = makeFixture()
  try {
    const clean = runCli(["audit", "src", "--ds", ".agents/ui/design-system.json"], dir)
    assert.equal(clean.status, 0)
    assert.equal(JSON.parse(clean.stdout).errors, 0)

    fs.writeFileSync(
      path.join(dir, "src/ui/bad-prim.ts"),
      'import { Screen } from "../screens/home"\nexport const x = "bg-slate-900 text-slate-100 #ffffff z-50 min-h-screen"\n'
    )
    fs.writeFileSync(
      path.join(dir, "src/screens/home.ts"),
      'export const y = new Intl.NumberFormat("es-CL").format(1)\nexport const label = "Crear Ticket"\n'
    )

    const dirty = runCli(["audit", "src", "--ds", ".agents/ui/design-system.json"], dir)
    assert.equal(dirty.status, 1)
    const report = JSON.parse(dirty.stdout)
    const rules = new Set(report.findings.map((f) => f.rule))
    assert.ok(rules.has("dag-upward-import"))
    assert.ok(rules.has("raw-tailwind-palette"))
    assert.ok(rules.has("raw-color-hex"))
    assert.ok(rules.has("unregistered-z-index"))
    assert.ok(rules.has("viewport-100vh"))
    assert.ok(rules.has("inline-formatter-outside-l0b"))
    assert.ok(rules.has("forbidden-glossary-term"))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
