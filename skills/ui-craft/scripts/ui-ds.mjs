#!/usr/bin/env node
import fs from "node:fs"
import path from "node:path"

const IGNORED_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next", "coverage"])
const TARGET_EXTS = new Set([".ts", ".tsx", ".js", ".mjs", ".html", ".css"])
const TOKEN_FILE_RE = /(tokens|theme|globals|variables)\.css$/i

function parseArgs(argv) {
  const [cmd, ...rest] = argv
  const opts = { cmd, positional: [], ds: null, archetype: null, blocks: [] }
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i]
    if (arg === "--ds" && rest[i + 1]) {
      opts.ds = rest[++i]
    } else if (arg === "--archetype" && rest[i + 1]) {
      opts.archetype = rest[++i]
    } else if (arg === "--blocks" && rest[i + 1]) {
      opts.blocks = rest[++i].split(",").map((s) => s.trim()).filter(Boolean)
    } else if (!arg.startsWith("-")) {
      opts.positional.push(arg)
    }
  }
  return opts
}

function toKebab(str) {
  return String(str)
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[^a-zA-Z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
}

function loadDtcgDerived(dsResolved, dsData) {
  const rel = dsData?.tokensFile
  if (!rel) return null
  const candidates = [path.resolve(rel), path.resolve(path.dirname(dsResolved), rel)]
  const found = candidates.find((p) => fs.existsSync(p))
  if (!found) return { missing: candidates[0], semanticTokens: [], allowedZIndex: [] }

  const dtcg = JSON.parse(fs.readFileSync(found, "utf8"))
  const semanticTokens = []
  const allowedZIndex = []

  const sysColor = dtcg?.sys?.color ?? {}
  for (const key of Object.keys(sysColor).sort()) {
    if (key.startsWith("$")) continue
    const name = toKebab(key)
    if (name.endsWith("-foreground")) semanticTokens.push(`text-${name}`)
    else if (name === "border" || name === "input") semanticTokens.push(`border-${name}`)
    else if (name === "ring") semanticTokens.push("ring-ring")
    else semanticTokens.push(`bg-${name}`)
  }

  const sysZ = dtcg?.sys?.zIndex ?? {}
  for (const key of Object.keys(sysZ).sort()) {
    if (key.startsWith("$")) continue
    allowedZIndex.push(`z-${toKebab(key)}`)
  }

  return { resolved: found, semanticTokens, allowedZIndex }
}

function loadDs(dsPath) {
  if (!dsPath) return null
  const resolved = path.resolve(dsPath)
  if (!fs.existsSync(resolved)) throw new Error(`Design system file not found: ${resolved}`)
  const data = JSON.parse(fs.readFileSync(resolved, "utf8"))
  const dtcg = loadDtcgDerived(resolved, data)
  return { resolved, data, dtcg }
}

function getEffectiveTokensFile(ds) {
  return ds?.install?.generatedTokensFile ?? ds?.paths?.tokensFile ?? null
}

function getEffectiveDarkSelector(ds) {
  return ds?.install?.darkSelector ?? ds?.theme?.darkSelector ?? '[data-mode="dark"]'
}

function getEffectiveUiAddCommand(ds) {
  return ds?.install?.uiAddCommand ?? ds?.paths?.uiAddCommand ?? null
}

function getEffectiveSemanticTokens(ds, dtcg) {
  if (dtcg?.semanticTokens?.length) return dtcg.semanticTokens
  return ds?.theme?.semanticTokens ?? []
}

function getEffectiveAllowedZIndex(ds, dtcg) {
  if (dtcg?.allowedZIndex?.length) return dtcg.allowedZIndex
  return ds?.theme?.allowedZIndex ?? []
}

function validateDs(ds, dtcg = null) {
  const errors = []
  const warnings = []
  if (!ds || typeof ds !== "object") return { valid: false, errors: ["Root must be a JSON object."], warnings }
  if (!["1.0", "2.0"].includes(ds.schemaVersion)) errors.push('schemaVersion must be "2.0" or "1.0".')
  if (typeof ds.project !== "string" || !ds.project.trim()) errors.push("project must be a non-empty string.")
  if (typeof ds.targetBinding !== "string" || !ds.targetBinding.trim()) errors.push("targetBinding must be a non-empty string.")
  if (!ds.paths || typeof ds.paths !== "object") errors.push("paths object is required.")

  if (ds.schemaVersion === "2.0") {
    if (!ds.install || typeof ds.install !== "object") errors.push("install object is required in schemaVersion 2.0.")
    if (dtcg?.missing) errors.push(`Linked tokensFile not found: ${dtcg.missing}`)
  } else {
    if (!ds.theme || typeof ds.theme !== "object") errors.push("theme object is required in schemaVersion 1.0.")
  }

  if (!getEffectiveTokensFile(ds)) warnings.push("No tokensFile configured; L0a exemption falls back to filename heuristic.")

  if (!Array.isArray(ds.contracts)) {
    errors.push("contracts must be an array.")
  } else {
    const knownSymbols = new Set([...(ds.primitives ?? []), ...ds.contracts.map((c) => c?.id).filter(Boolean)])
    for (const [idx, c] of ds.contracts.entries()) {
      if (!c || typeof c.id !== "string" || !c.id.trim()) errors.push(`contracts[${idx}].id is required.`)
      if (!["L2", "L3"].includes(c?.layer)) errors.push(`contracts[${idx}].layer must be "L2" or "L3".`)
      if (typeof c?.path !== "string" || !c.path.trim()) errors.push(`contracts[${idx}].path is required.`)
      if (!Array.isArray(c?.slots)) errors.push(`contracts[${idx}].slots must be an array.`)
      if (Array.isArray(c?.uses)) {
        for (const dep of c.uses) {
          if (!knownSymbols.has(dep)) errors.push(`contracts[${idx}] (${c.id}) unknown dependency in uses: "${dep}".`)
        }
      }
      if (c?.layer === "L3" && Array.isArray(c?.consumers) && c.consumers.length < 2) {
        warnings.push(`L3 contract "${c.id}" lists fewer than 2 consumers (${c.consumers.length}).`)
      }
    }
  }

  if (ds.glossary !== undefined) {
    if (!Array.isArray(ds.glossary)) {
      errors.push("glossary must be an array.")
    } else {
      for (const [idx, g] of ds.glossary.entries()) {
        if (typeof g?.canonical !== "string" || !g.canonical.trim()) errors.push(`glossary[${idx}].canonical is required.`)
        if (!Array.isArray(g?.forbidden)) errors.push(`glossary[${idx}].forbidden must be an array.`)
      }
    }
  }
  if (ds.archetypes !== undefined && (typeof ds.archetypes !== "object" || Array.isArray(ds.archetypes))) {
    errors.push("archetypes must be a keyed object.")
  }
  return { valid: errors.length === 0, errors, warnings }
}

function buildStaticPrefix(ds, dtcg = null) {
  const p = ds.paths ?? {}
  const t = ds.theme ?? {}
  const tokensFile = getEffectiveTokensFile(ds) ?? "tokens.css"
  const darkSelector = getEffectiveDarkSelector(ds)
  const uiAddCommand = getEffectiveUiAddCommand(ds)
  const semanticTokens = getEffectiveSemanticTokens(ds, dtcg)
  const allowedZIndex = getEffectiveAllowedZIndex(ds, dtcg)

  const lines = [
    `[UI STATIC PREFIX - ${ds.project ?? "project"} (${ds.targetBinding ?? "web-effect-ui"}) v${ds.schemaVersion ?? "1.0"}]`,
    `DAG: L0a=${tokensFile}${ds.tokensFile ? ` (src: ${ds.tokensFile})` : ""} | L0b=${p.formattersDir ?? "formatters"} | L1=${p.primitivesDir ?? "src/ui"} | L2=${p.patternsDir ?? "src/patterns"} | L3=${p.domainBlocksDir ?? "src/blocks"} | L4=${p.screensDir ?? "src/screens"}`,
    `Theme: dark=${darkSelector} | z-ladder=${allowedZIndex.join(",") || "semantic-only"} | default=${t.archetypeDefault ?? "app-workflow"}`,
    `Tokens: ${semanticTokens.join(", ") || "semantic-only (no raw hex/palette)"}`,
    `L1 ready: ${(ds.primitives ?? []).join(", ") || "check src/ui"}${Array.isArray(uiAddCommand) ? ` (add: ${uiAddCommand.join(" ")})` : ""}`
  ]
  if (ds.glossary?.length) {
    lines.push(`Glossary: ${ds.glossary.map((g) => `${g.canonical} (!=${g.forbidden.join("/")})`).join(" ; ")}`)
  }
  if (ds.multiScope?.enabled) {
    lines.push(
      `Multi-scope (${ds.multiScope.scopeNoun}): clear state on switch; require ${ds.multiScope.contextBanner} on [${(ds.multiScope.highStakesFlows ?? []).join(",")}]; role cue=${ds.multiScope.roleCue} (Theme != Role).`
    )
  }
  lines.push(
    "Rules: Effect UI h-builders (no JSX), Schema.Option/TaggedEnum/$.evolve/h.isRunning, native button/a, min-h-dvh, zero raw hex/Tailwind palettes/z-[*]/direct I/O."
  )
  return lines.join("\n")
}

function buildSlice(ds, archetypeId, blockIds) {
  const sections = []
  if (archetypeId) {
    const arch = ds.archetypes?.[archetypeId]
    if (!arch) throw new Error(`Archetype not found in design-system.json: ${archetypeId}`)
    sections.push(
      `Archetype (${archetypeId}): ${arch.layout}${arch.urlState?.length ? ` | URL state: ${arch.urlState.join(", ")}` : ""}`
    )
  }
  const allContracts = ds.contracts ?? []
  const byId = new Map(allContracts.map((c) => [c.id, c]))
  const missingBlocks = blockIds.filter((id) => !byId.has(id))
  if (missingBlocks.length > 0) {
    throw new Error(`Contracts not found in design-system.json: ${missingBlocks.join(", ")}`)
  }
  const contracts = blockIds.length === 0 ? allContracts : blockIds.map((id) => byId.get(id))
  for (const c of contracts) {
    const parts = [
      `${c.id} [${c.layer}] (${c.path})`,
      `slots: [${(c.slots ?? []).join(", ")}]`,
      `variants: [${(c.variants ?? []).join(", ")}]`
    ]
    if (c.uses?.length) parts.push(`uses: [${c.uses.join(", ")}]`)
    if (c.events?.length) parts.push(`events: [${c.events.join(", ")}]`)
    if (c.states?.length) parts.push(`states: [${c.states.join(", ")}]`)
    parts.push(`invariants: ${(c.invariants ?? []).join("; ")}`)
    parts.push(`out-of-scope: ${(c.nonResponsibilities ?? []).join("; ")}`)
    sections.push(parts.join(" | "))
  }
  return {
    archetype: archetypeId ?? null,
    contractsMatched: contracts.map((c) => c.id),
    upstreamContracts: sections.join("\n") || "None"
  }
}

function collectFiles(targetPath, acc = []) {
  const stat = fs.statSync(targetPath)
  if (stat.isFile()) {
    if (TARGET_EXTS.has(path.extname(targetPath))) acc.push(targetPath)
    return acc
  }
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue
    const full = path.join(targetPath, entry.name)
    if (entry.isDirectory()) collectFiles(full, acc)
    else if (TARGET_EXTS.has(path.extname(entry.name))) acc.push(full)
  }
  return acc
}

function normRel(absPath) {
  return path.relative(process.cwd(), path.resolve(absPath)).split(path.sep).join("/")
}

function normDir(dir) {
  return dir ? dir.replace(/^\.\/|\/+$/g, "") : null
}

function isInsideDir(relFile, dir) {
  const d = normDir(dir)
  if (!d) return false
  return relFile === d || relFile.startsWith(`${d}/`)
}

function resolveImportTarget(fileAbs, specifier, dsPaths) {
  if (specifier.startsWith(".")) {
    return normRel(path.resolve(path.dirname(fileAbs), specifier))
  }
  for (const key of ["primitivesDir", "patternsDir", "domainBlocksDir", "screensDir", "formattersDir"]) {
    const dir = normDir(dsPaths?.[key])
    if (!dir) continue
    const base = path.posix.basename(dir)
    if (specifier === dir || specifier.startsWith(`${dir}/`)) return specifier
    if (specifier === `#${base}` || specifier.startsWith(`#${base}/`)) {
      return `${dir}${specifier.slice(base.length + 1)}`
    }
  }
  return null
}

function auditTarget(targetPath, loaded) {
  const ds = loaded?.data ?? null
  const dtcg = loaded?.dtcg ?? null
  const resolvedTarget = path.resolve(targetPath)
  if (!fs.existsSync(resolvedTarget)) throw new Error(`Target not found: ${resolvedTarget}`)
  const files = collectFiles(resolvedTarget)
  const findings = []

  const dsPaths = ds?.paths ?? {}
  const tokenRel = normDir(getEffectiveTokensFile(ds))
  const allowlist = new Set((ds?.governance?.allowlistPaths ?? []).map(normDir).filter(Boolean))
  const strictGlossary = Boolean(ds?.governance?.strictGlossary)
  const formattersDir = dsPaths.formattersDir ?? null
  const primitivesDir = dsPaths.primitivesDir ?? null
  const patternsDir = dsPaths.patternsDir ?? null
  const domainBlocksDir = dsPaths.domainBlocksDir ?? null
  const screensDir = dsPaths.screensDir ?? null
  const allowedZ = new Set(getEffectiveAllowedZIndex(ds, dtcg))
  const glossary = ds?.glossary ?? []

  const baseRules = [
    {
      id: "raw-color-hex",
      severity: "error",
      skipToken: true,
      skipHrefAnchor: true,
      re: /(?<![&\w])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![0-9a-fA-F\w-])/g,
      msg: "Raw hex color outside L0a token file."
    },
    {
      id: "raw-tailwind-palette",
      severity: "error",
      skipToken: true,
      re: /\b(?:bg|text|border|ring|fill|stroke)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g,
      msg: "Raw Tailwind palette class outside L0a."
    },
    {
      id: "arbitrary-z-index",
      severity: "error",
      skipToken: true,
      re: /\bz-\[\d+\]/g,
      msg: "Arbitrary z-index; use closed layering ladder."
    },
    {
      id: "viewport-100vh",
      severity: "error",
      skipToken: false,
      re: /\b(?:min-h-screen|h-screen|100vh)\b/g,
      msg: "Use dvh (min-h-dvh / h-dvh) instead of 100vh/screen."
    },
    {
      id: "dom-query-escape",
      severity: "error",
      skipToken: true,
      skipHtmlBoot: true,
      re: /\bdocument\.(?:querySelector|querySelectorAll|getElementById)\b/g,
      msg: "Direct DOM query; use Html.ref + HtmlCommand."
    },
    {
      id: "direct-io-in-ui",
      severity: "error",
      skipToken: true,
      re: /\b(?:localStorage\.|sessionStorage\.|fetch\s*\()/g,
      msg: "Direct browser I/O in UI; route via Effect Command/Layer."
    },
    {
      id: "target-blank-noopener",
      severity: "error",
      skipToken: true,
      re: /target\s*[:=]\s*["']_blank["'](?!.*noopener)/g,
      msg: 'target="_blank" without rel="noopener".'
    },
    {
      id: "generic-cta-copy",
      severity: "warning",
      skipToken: true,
      re: /\.children\(\s*["'](?:OK|Submit|Confirm|Click here)["']\s*\)/g,
      msg: "Generic CTA copy; use Verb + Object."
    }
  ]

  for (const file of files) {
    const rel = normRel(file)
    const ext = path.extname(file)
    const isHtml = ext === ".html"
    const isCode = [".ts", ".tsx", ".js", ".mjs"].includes(ext)
    const isTokenFile = TOKEN_FILE_RE.test(rel) || (tokenRel !== null && rel === tokenRel) || allowlist.has(rel)
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/)
    let inStyle = false

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i]
      if (isHtml && /<style\b/i.test(line)) inStyle = true
      if (isHtml && /<\/style>/i.test(line)) {
        inStyle = false
        continue
      }

      for (const r of baseRules) {
        if (r.skipToken && (isTokenFile || inStyle)) continue
        if (r.skipHtmlBoot && isHtml && /BrowserHost\.mount/.test(line)) continue
        if (r.skipHrefAnchor && /href\s*[:=]\s*["']#/.test(line)) continue
        r.re.lastIndex = 0
        let m
        while ((m = r.re.exec(line)) !== null) {
          findings.push({ file: rel, line: i + 1, rule: r.id, severity: r.severity, match: m[0], message: r.msg })
        }
      }

      if (!isTokenFile && !inStyle && allowedZ.size > 0) {
        const zRe = /\bz-(?:10|20|30|40|50)\b/g
        let zm
        while ((zm = zRe.exec(line)) !== null) {
          if (!allowedZ.has(zm[0])) {
            findings.push({
              file: rel,
              line: i + 1,
              rule: "unregistered-z-index",
              severity: "error",
              match: zm[0],
              message: `z-index ${zm[0]} outside design-system allowedZIndex.`
            })
          }
        }
      }

      if (isCode && formattersDir && !isInsideDir(rel, formattersDir)) {
        const intlMatch = /\b(?:new\s+Intl\.(?:NumberFormat|DateTimeFormat)|\.toLocale(?:Date|Time)?String\s*\()/.exec(line)
        if (intlMatch) {
          findings.push({
            file: rel,
            line: i + 1,
            rule: "inline-formatter-outside-l0b",
            severity: "error",
            match: intlMatch[0],
            message: `Move formatting into L0b (${formattersDir}).`
          })
        }
      }

      if (isCode && !isTokenFile && glossary.length > 0) {
        const literals = [...line.matchAll(/(["'`])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2])
        for (const lit of literals) {
          for (const entry of glossary) {
            for (const bad of entry.forbidden ?? []) {
              const badRe = new RegExp(`\\b${bad.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i")
              if (badRe.test(lit)) {
                findings.push({
                  file: rel,
                  line: i + 1,
                  rule: "forbidden-glossary-term",
                  severity: strictGlossary ? "error" : "warning",
                  match: bad,
                  message: `Use canonical term "${entry.canonical}" instead of "${bad}".`
                })
              }
            }
          }
        }
      }

      if (isCode && /^\s*import\b/.test(line)) {
        const imp = /from\s+["']([^"']+)["']/.exec(line)?.[1]
        if (!imp) continue
        const targetRel = resolveImportTarget(file, imp, dsPaths)
        if (!targetRel) continue
        if (
          isInsideDir(rel, primitivesDir) &&
          (isInsideDir(targetRel, patternsDir) || isInsideDir(targetRel, domainBlocksDir) || isInsideDir(targetRel, screensDir))
        ) {
          findings.push({ file: rel, line: i + 1, rule: "dag-upward-import", severity: "error", match: imp, message: "L1 primitive must not import from L2/L3/L4." })
        } else if (isInsideDir(rel, patternsDir) && (isInsideDir(targetRel, domainBlocksDir) || isInsideDir(targetRel, screensDir))) {
          findings.push({ file: rel, line: i + 1, rule: "dag-upward-import", severity: "error", match: imp, message: "L2 pattern must not import from L3/L4." })
        } else if (isInsideDir(rel, domainBlocksDir) && isInsideDir(targetRel, screensDir)) {
          findings.push({ file: rel, line: i + 1, rule: "dag-upward-import", severity: "error", match: imp, message: "L3 domain block must not import from L4 screen." })
        }
      }
    }
  }

  const errors = findings.filter((f) => f.severity === "error").length
  const warnings = findings.filter((f) => f.severity === "warning").length
  return { target: resolvedTarget, dsLoaded: Boolean(ds), schemaVersion: ds?.schemaVersion ?? null, filesScanned: files.length, errors, warnings, findings }
}

try {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.cmd === "validate") {
    const loaded = loadDs(opts.ds)
    if (!loaded) throw new Error("--ds <path> is required for validate")
    const result = validateDs(loaded.data, loaded.dtcg)
    process.stdout.write(`${JSON.stringify({ ds: loaded.resolved, dtcg: loaded.dtcg?.resolved ?? null, ...result }, null, 2)}\n`)
    process.exit(result.valid ? 0 : 1)
  }
  if (opts.cmd === "prefix") {
    const loaded = loadDs(opts.ds)
    if (!loaded) throw new Error("--ds <path> is required for prefix")
    const check = validateDs(loaded.data, loaded.dtcg)
    if (!check.valid) throw new Error(`Invalid design-system.json: ${check.errors.join(" ")}`)
    const prefix = buildStaticPrefix(loaded.data, loaded.dtcg)
    process.stdout.write(`${JSON.stringify({ ds: loaded.resolved, lineCount: prefix.split("\n").length, prefix }, null, 2)}\n`)
    process.exit(0)
  }
  if (opts.cmd === "slice") {
    const loaded = loadDs(opts.ds)
    if (!loaded) throw new Error("--ds <path> is required for slice")
    const result = buildSlice(loaded.data, opts.archetype, opts.blocks)
    process.stdout.write(`${JSON.stringify({ ds: loaded.resolved, ...result }, null, 2)}\n`)
    process.exit(0)
  }
  if (opts.cmd === "audit") {
    const target = opts.positional[0] ?? "."
    const loaded = loadDs(opts.ds)
    const report = auditTarget(target, loaded)
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
    process.exit(report.errors > 0 ? 1 : 0)
  }
  process.stderr.write("Usage: ui-ds.mjs <validate|prefix|slice|audit> [target] [--ds path] [--archetype id] [--blocks a,b]\n")
  process.exit(2)
} catch (err) {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(2)
}
