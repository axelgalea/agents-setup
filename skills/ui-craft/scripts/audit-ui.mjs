#!/usr/bin/env node
import fs from "node:fs"
import path from "node:path"

const USAGE = "Usage: audit-ui.mjs <file-or-src-dir> [more files or dirs...]"
const PROTECTED_ENV_PREFIX = "." + "env"

const IGNORED_DIRS = new Set([
  ".astro", ".cache", ".git", ".next", ".nuxt", ".output", ".parcel-cache",
  ".svelte-kit", ".turbo", ".vercel", ".vite", "__generated__", "build",
  "coverage", "dist", "generated", "node_modules", "out", "storybook-static",
  "target", "vendor"
])
// Scan only UI code and HTML so theme CSS stays owned by the app's convention.
const TARGET_EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".html"])

const RULES = [
  {
    id: "raw-color-hex",
    re: /(?<![&\w])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![0-9a-fA-F\w-])/g,
    message: "Raw hex color in UI code; use semantic theme tokens.",
    skip: (line, m) => /(?:href|url)\s*(?:[:=]|\()\s*["']?$/i.test(line.slice(0, m.index))
  },
  {
    id: "raw-tailwind-palette",
    re: /\b(?:bg|text|border|ring|fill|stroke|outline|from|via|to|decoration|accent|caret|divide)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g,
    message: "Raw Tailwind palette class; use semantic theme tokens."
  },
  {
    id: "arbitrary-z-index",
    re: /\bz-\[\d+\]/g,
    message: "Arbitrary z-index; use the project z-index scale."
  },
  {
    id: "viewport-100vh",
    includeStyle: true,
    re: /\b(?:min-h-screen|h-screen|100vh)\b/g,
    message: "Use dvh (min-h-dvh or h-dvh) instead of 100vh or screen."
  },
  {
    id: "dom-query-escape",
    re: /\bdocument\.(?:querySelector|querySelectorAll|getElementById)\b/g,
    message: "Direct DOM query; use Html.ref and HtmlCommand.",
    skip: (line, _m, isHtml) => isHtml && /BrowserHost\.mount/.test(line)
  },
  {
    id: "direct-io-in-ui",
    re: /(?:\b(?:localStorage|sessionStorage)\.|(?:\b(?:window|globalThis)\.|(?<![.\w]))fetch\s*\()/g,
    message: "Direct browser I/O in UI; route via Effect Command or Layer."
  },
  {
    id: "target-blank-noopener",
    re: /(?:target\s*[:=]\s*|\.\s*target\s*\(\s*)["']_blank["']/g,
    message: 'target="_blank" without rel="noopener".',
    skip: (line) => /\bnoopener\b/i.test(line)
  },
  {
    id: "generic-cta-copy",
    severity: "warning",
    re: /\.children\(\s*["'](?:OK|Submit|Confirm|Click here)["']\s*\)/gi,
    message: "Generic CTA copy; use Verb + Object."
  }
]

const isEnvName = (name) => name.toLowerCase().startsWith(PROTECTED_ENV_PREFIX)
const hasEnvSegment = (p) => p.split(/[\\/]+/).some(isEnvName)

function displayPath(absPath) {
  const rel = path.relative(process.cwd(), absPath)
  if (!rel) return "."
  return !rel.startsWith("..") && !path.isAbsolute(rel)
    ? rel.split(path.sep).join("/")
    : absPath.split(path.sep).join("/")
}

function parseArgs(argv) {
  if (argv.length === 0) throw new Error(`Missing target path.\n${USAGE}`)
  for (const arg of argv) {
    if (arg.startsWith("-")) throw new Error(`Unknown option: ${arg}\n${USAGE}`)
    if (!arg.trim()) throw new Error(`Empty target path.\n${USAGE}`)
  }
  return argv
}

function lstatTarget(targetPath, label) {
  try {
    return fs.lstatSync(targetPath)
  } catch (err) {
    throw new Error(err?.code === "ENOENT" ? `Target not found: ${label}` : `Cannot access target: ${label}`)
  }
}

function checkTarget(rawTarget) {
  const resolved = path.resolve(rawTarget)
  if (hasEnvSegment(rawTarget) || hasEnvSegment(resolved)) {
    throw new Error("Refused protected environment file path.")
  }
  const root = path.parse(resolved).root
  const baseSegs = path.isAbsolute(rawTarget) ? [] : process.cwd().slice(root.length).split(path.sep)
  const targetSegs = (path.isAbsolute(rawTarget) ? rawTarget.slice(root.length) : rawTarget).split(/[\\/]+/)
  let cur = root
  let stat = lstatTarget(cur, rawTarget)
  for (const seg of [...baseSegs, ...targetSegs]) {
    if (!seg || seg === ".") continue
    cur = seg === ".." ? path.dirname(cur) : path.join(cur, seg)
    stat = lstatTarget(cur, rawTarget)
    if (seg !== ".." && stat.isSymbolicLink()) throw new Error(`Refused symlink path: ${rawTarget}`)
  }
  if (!stat.isFile() && !stat.isDirectory()) throw new Error(`Unsupported target type: ${rawTarget}`)
  return { resolved: cur, stat }
}

function walkDir(dirPath, files) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true })
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  for (const entry of entries) {
    if (isEnvName(entry.name)) continue
    const full = path.join(dirPath, entry.name)
    if (entry.isSymbolicLink()) {
      process.stderr.write(`Skipped symlink: ${displayPath(full)}\n`)
    } else if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) walkDir(full, files)
    } else if (entry.isFile() && TARGET_EXTS.has(path.extname(entry.name).toLowerCase())) {
      files.add(full)
    }
  }
}

function readRegularFile(filePath) {
  const fd = fs.openSync(filePath, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0))
  try {
    if (!fs.fstatSync(fd).isFile()) throw new Error(`Not a regular file: ${displayPath(filePath)}`)
    return fs.readFileSync(fd, "utf8")
  } finally {
    fs.closeSync(fd)
  }
}

function maskHtmlStyle(line, state) {
  if (!state.isHtml) return line
  let out = ""
  let rest = line
  while (rest) {
    const match = (state.inStyle ? /<\/style\s*>/i : /<style\b[^>]*>/i).exec(rest)
    if (!match) return state.inStyle ? out : out + rest
    if (!state.inStyle) out += rest.slice(0, match.index)
    state.inStyle = !state.inStyle
    rest = rest.slice(match.index + match[0].length)
  }
  return out
}

function auditFile(filePath, findings) {
  const rel = displayPath(filePath)
  const isHtml = path.extname(filePath).toLowerCase() === ".html"
  const state = { isHtml, inStyle: false }
  const lines = readRegularFile(filePath).split(/\r?\n/)

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i]
    const nonStyleLine = maskHtmlStyle(rawLine, state)
    for (const rule of RULES) {
      const text = rule.includeStyle ? rawLine : nonStyleLine
      if (!text) continue
      rule.re.lastIndex = 0
      let match
      while ((match = rule.re.exec(text)) !== null) {
        if (rule.skip?.(text, match, isHtml)) continue
        findings.push({
          file: rel,
          line: i + 1,
          rule: rule.id,
          severity: rule.severity ?? "error",
          match: match[0],
          message: rule.message
        })
      }
    }
  }
}

try {
  const files = new Set()
  for (const rawTarget of parseArgs(process.argv.slice(2))) {
    const { resolved, stat } = checkTarget(rawTarget)
    if (stat.isDirectory()) walkDir(resolved, files)
    else if (TARGET_EXTS.has(path.extname(resolved).toLowerCase())) files.add(resolved)
  }
  const findings = []
  for (const file of files) auditFile(file, findings)
  const errors = findings.filter((f) => f.severity === "error").length
  const warnings = findings.length - errors
  process.stdout.write(`${JSON.stringify({ filesScanned: files.size, errors, warnings, findings })}\n`)
  process.exitCode = errors > 0 ? 1 : 0
} catch (err) {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`)
  process.exitCode = 2
}
