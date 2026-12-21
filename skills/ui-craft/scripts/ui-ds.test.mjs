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

function makeFixture(version = "2.0") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ui-ds-test-"))
  fs.mkdirSync(path.join(dir, ".agents/ui"), { recursive: true })
  fs.mkdirSync(path.join(dir, "src/styles"), { recursive: true })
  fs.mkdirSync(path.join(dir, "src/lib/formatters"), { recursive: true })
  fs.mkdirSync(path.join(dir, "src/ui"), { recursive: true })
  fs.mkdirSync(path.join(dir, "src/patterns"), { recursive: true })
  fs.mkdirSync(path.join(dir, "src/blocks"), { recursive: true })
  fs.mkdirSync(path.join(dir, "src/screens"), { recursive: true })

  if (version === "2.0") {
    const dtcg = {
      sys: {
        color: {
          background: { $type: "color", $value: "oklch(0.985 0.002 247)" },
          foreground: { $type: "color", $value: "oklch(0.18 0.015 260)" },
          primary: { $type: "color", $value: "oklch(0.42 0.14 255)" }
        },
        zIndex: {
          base: { $type: "number", $value: 0 },
          modal: { $type: "number", $value: 40 }
        }
      }
    }
    fs.writeFileSync(path.join(dir, ".agents/ui/tokens.dtcg.json"), JSON.stringify(dtcg, null, 2))
  }

  const ds =
    version === "2.0"
      ? {
          schemaVersion: "2.0",
          project: "demo-app",
          targetBinding: "web-effect-ui",
          tokensFile: ".agents/ui/tokens.dtcg.json",
          install: {
            targetAdapter: "tailwind-v4-shadcn",
            cssEntry: "src/styles/globals.css",
            generatedTokensFile: "src/styles/tokens.css",
            darkSelector: '.dark, [data-mode="dark"]',
            uiAddCommand: ["pnpm", "ui:add"]
          },
          theme: { archetypeDefault: "app-workflow" },
          paths: {
            formattersDir: "src/lib/formatters",
            primitivesDir: "src/ui",
            patternsDir: "src/patterns",
            domainBlocksDir: "src/blocks",
            screensDir: "src/screens"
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
              uses: ["Button"],
              consumers: ["ListScreen", "OverviewScreen"],
              slots: ["title", "badges"],
              variants: ["compact"],
              events: ["OnSelect"],
              states: ["ready", "loading"],
              invariants: ["No mutations"],
              nonResponsibilities: ["Routing"]
            }
          ],
          governance: { strictGlossary: true, allowlistPaths: ["src/styles/tokens.css"] }
        }
      : {
          schemaVersion: "1.0",
          project: "demo-app",
          targetBinding: "web-effect-ui",
          theme: {
            darkSelector: '[data-mode="dark"]',
            archetypeDefault: "app-workflow",
            semanticTokens: ["bg-background", "bg-card", "text-foreground", "bg-primary"],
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
          archetypes: { "list-catalog": { layout: "PageHeader + DataTable", urlState: ["q"] } },
          contracts: [
            {
              id: "OficioCard",
              layer: "L3",
              path: "src/blocks/oficio-card.ts",
              slots: ["title"],
              variants: ["compact"],
              invariants: ["No mutations"],
              nonResponsibilities: ["Routing"]
            }
          ]
        }

  fs.writeFileSync(path.join(dir, ".agents/ui/design-system.json"), JSON.stringify(ds, null, 2))
  fs.writeFileSync(path.join(dir, "src/styles/tokens.css"), ":root { --background: oklch(0.985 0.002 247); }\n")
  fs.writeFileSync(path.join(dir, "src/lib/formatters/money.ts"), "export const fmt = (n: number) => new Intl.NumberFormat('es-CL').format(n)\n")
  fs.writeFileSync(path.join(dir, "src/ui/button.ts"), 'import { Html } from "effect/ui/html"\nexport const Btn = (h: Html.H) => h.button.class("bg-primary").children("Save item")\n')
  return dir
}

test("v2.0 derives tokens from DTCG, emits graph slice, and supports strictGlossary", () => {
  const dir = makeFixture("2.0")
  try {
    const val = runCli(["validate", "--ds", ".agents/ui/design-system.json"], dir)
    assert.equal(val.status, 0, val.stdout || val.stderr)
    assert.equal(JSON.parse(val.stdout).valid, true)

    const pref = runCli(["prefix", "--ds", ".agents/ui/design-system.json"], dir)
    assert.equal(pref.status, 0)
    const prefJson = JSON.parse(pref.stdout)
    assert.match(prefJson.prefix, /bg-primary/)
    assert.match(prefJson.prefix, /z-modal/)
    assert.match(prefJson.prefix, /ScopeLockBanner/)

    const sl = runCli(["slice", "--ds", ".agents/ui/design-system.json", "--archetype", "list-catalog", "--blocks", "OficioCard"], dir)
    assert.equal(sl.status, 0)
    const slJson = JSON.parse(sl.stdout)
    assert.match(slJson.upstreamContracts, /uses: \[Button\]/)
    assert.match(slJson.upstreamContracts, /events: \[OnSelect\]/)

    fs.writeFileSync(path.join(dir, "src/screens/home.ts"), 'export const label = "Crear Ticket"\n')
    const dirty = runCli(["audit", "src", "--ds", ".agents/ui/design-system.json"], dir)
    assert.equal(dirty.status, 1)
    const report = JSON.parse(dirty.stdout)
    assert.ok(report.findings.some((f) => f.rule === "forbidden-glossary-term" && f.severity === "error"))
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test("v1.0 remains backward-compatible", () => {
  const dir = makeFixture("1.0")
  try {
    const val = runCli(["validate", "--ds", ".agents/ui/design-system.json"], dir)
    assert.equal(val.status, 0)
    const clean = runCli(["audit", "src", "--ds", ".agents/ui/design-system.json"], dir)
    assert.equal(clean.status, 0)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
