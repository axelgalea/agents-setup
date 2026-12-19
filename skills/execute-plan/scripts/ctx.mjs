#!/usr/bin/env node
// Run from the project root. Only the TypeScript commands need a local compiler.
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { safe, validate } from './task-gate.mjs'

const root = process.cwd()
const defaultMap = 'docs/ai/map.md'
const check = (ok, message) => { if (!ok) throw new Error(message) }
const read = (file) => fs.readFileSync(file, 'utf8')
const json = (file) => JSON.parse(read(file))

// The manifest and card bundle can live in a private temporary directory.
function input(file) {
  const absolute = path.resolve(file)
  const parts = absolute.slice(path.parse(absolute).root.length).split(path.sep)
  let current = path.parse(absolute).root
  for (const part of parts) {
    current = path.join(current, part)
    check(!/^(?:\.git$|\.env)/i.test(part) && !fs.lstatSync(current).isSymbolicLink(), 'Unsafe input: ' + file)
  }
  return read(absolute)
}

function source(file) {
  safe(file)
  return read(file)
}

const fields = [
  'Task ID', 'Orientation (context only)', 'Objective & acceptance criteria',
  'Upstream contracts', 'Read first', 'Allowed write-set', 'Do not touch',
  'Known pitfall', 'Local check'
]
const leaks = /(?:\.agents\/dev\/|docs\/plans\/|\btotal tasks?\b|\btask\s+\d+\s+of\s+\d+\b|\b\d+ tasks?\b)/i

function validateCards(text, tasks) {
  const remaining = new Map(tasks.map(t => [t.id, t]))
  const cards = text.replace(/\r\n/g, '\n').trim().split(/(?=^Task ID:)/m)
  for (const card of cards) {
    const lines = card.trim().split('\n')
    check(lines.length === fields.length, 'Expected nine lines per card. Supply only the card text.')
    const values = fields.map((name, i) => {
      const line = lines[i]
      const value = line.slice(name.length + 1).trim()
      check(line.startsWith(name + ':') && value, 'Missing, empty or misplaced field: ' + name)
      return value
    })
    const id = values[0]
    const task = remaining.get(id)
    check(task, 'Unknown or duplicate card: ' + id)
    remaining.delete(id)
    check(!leaks.test(card), 'Possible plan disclosure in ' + id)
    let files
    try { files = JSON.parse(values[5]) } catch { throw new Error('Invalid write-set JSON in ' + id) }
    check(Array.isArray(files) && JSON.stringify(files.sort()) === JSON.stringify([...task.files].sort()),
      'Invalid or mismatched Allowed write-set in ' + id)
  }
  check(!remaining.size, 'Missing cards: ' + [...remaining.keys()].join(', '))
}

function validatePlan([manifest, cards]) {
  check(manifest, 'Usage: validate-plan <manifest.json> [cards.txt]')
  const plan = { parallel: 2, commitMode: 'per-task', ...JSON.parse(input(manifest)) }
  validate(plan)
  for (const argv of [plan.finalCheck, ...plan.tasks.map(t => t.check)]) {
    check(argv.every(arg => arg.trim() && !/[\0\r\n;|<>`]|\$\(|&&/.test(arg)), 'Invalid check argument or shell operator')
  }
  for (const task of plan.tasks) {
    check(new Set(task.files).size === task.files.length, 'Duplicate target in ' + task.id)
    if (task.domain !== undefined) check(typeof task.domain === 'string' && /^[\w.-]+$/.test(task.domain), 'Invalid domain')
    if (task.tier !== undefined) check(['flash-lite', 'flash', 'flash-max', 'sonnet'].includes(task.tier), 'Invalid builder tier')
  }
  if (cards) validateCards(input(cards), plan.tasks)
  console.log(`Validated ${plan.tasks.length} task(s)${cards ? ' and cards' : ' (manifest only)'}.`)
}

function directories(parent) {
  safe(parent, true)
  if (!fs.existsSync(parent)) return []
  return fs.readdirSync(parent, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith('.'))
    .map(entry => parent + '/' + entry.name)
}

function packageAt(dir) {
  const file = dir + '/package.json'
  safe(file)
  if (fs.existsSync(file)) return json(file)
}

function initMap(args) {
  check(!args.length, 'Usage: init-map (creates docs/ai/map.md without overwriting)')
  safe(defaultMap)
  const lines = ['# Repository map', '', '## Global']
  for (const dir of directories('repos')) {
    const sub = dir + '/packages/' + path.basename(dir)
    const nested = packageAt(sub)
    const pkg = nested ?? packageAt(dir)
    if (!pkg?.name || !pkg.version) continue
    const base = nested ? sub : dir
    safe(base + '/src', true)
    const location = fs.existsSync(base + '/src') ? base + '/src' : base
    lines.push('- `' + pkg.name + '@' + pkg.version + '` -> `' + location + '/`')
  }
  const roots = [...directories('apps'), ...directories('packages')]
  if (!roots.length) lines.push('', '## Domain: core')
  for (const dir of roots) lines.push('', '## Domain: ' + dir.replace('/', '-'), '- Root: `' + dir + '`')
  lines.push('', '<!-- Add verified examples, tests and conventions to each domain. -->', '')
  fs.mkdirSync(path.dirname(defaultMap), { recursive: true })
  fs.writeFileSync(defaultMap, lines.join('\n'), { flag: 'wx' })
  console.log('Created ' + defaultMap)
}

function checkMirror(name, version, dir) {
  check(/^repos\/[^/]+/.test(dir) && /^(?:@[\w.-]+\/)?[\w-][\w.-]*$/.test(name), 'Invalid mirror: ' + dir)
  safe(dir, true)
  check(fs.existsSync(dir), 'Missing mirror: ' + dir)
  let pkg
  for (let p = dir; p !== 'repos'; p = path.posix.dirname(p)) {
    pkg = packageAt(p)
    if (pkg?.name) break
  }
  check(pkg?.name === name && pkg.version === version, 'Mirror package or version mismatch: ' + dir)
  const installed = 'node_modules/' + name + '/package.json'
  try {
    safe(installed)
  } catch {
    console.error('Skipping linked or unsafe installed package: ' + name)
    return
  }
  if (!fs.existsSync(installed)) {
    console.error('Installed version unknown for ' + name)
  } else {
    check(json(installed).version === version, 'Installed version mismatch: ' + name)
  }
}

function checkMap([file = defaultMap]) {
  const lines = source(file).split(/\r?\n/)
  for (const [i, line] of lines.entries()) {
    const mirror = line.match(/`([^`]+)@([^`]+)`\s*->\s*`([^`]+?)\/?`/)
    if (mirror) {
      checkMirror(...mirror.slice(1))
      continue
    }
    for (const [, token] of line.matchAll(/`([^`]+)`/g)) {
      const range = token.match(/^(.+):(\d+)-(\d+)$/)
      if (!range && (!token.includes('/') || /\s|:\/\/|^@/.test(token))) continue
      const target = range ? range[1] : token.replace(/\/$/, '')
      if (range) {
        const text = source(target)
        const total = text ? text.replace(/\r?\n$/, '').split(/\r?\n/).length : 0
        const start = Number(range[2]), end = Number(range[3])
        check(start > 0 && start <= end && end <= total, `${file}:${i + 1}: invalid range ${token}`)
      } else {
        const parent = path.posix.dirname(target)
        if (parent !== '.') safe(parent, true)
        safe(target, fs.lstatSync(target, { throwIfNoEntry: false })?.isDirectory())
        check(fs.existsSync(target), 'Missing path: ' + target)
      }
    }
  }
  console.log('Checked ' + file)
}

function compiler(dir = root) {
  try {
    return createRequire(path.join(dir, 'package.json'))('typescript')
  } catch {
    throw new Error('Local TypeScript compiler API unavailable. Use verified source ranges or project checks.')
  }
}

function parse(ts, file) {
  const sf = ts.createSourceFile(file, source(file), ts.ScriptTarget.Latest, true)
  check(!sf.parseDiagnostics.length, 'Cannot parse ' + file)
  return sf
}

function range(sf, node) {
  const line = pos => sf.getLineAndCharacterOfPosition(pos).line + 1
  return [line(node.getStart(sf)), line(node.getEnd())]
}

function anchors([file, ...symbols]) {
  check(file, 'Usage: anchors <file> [symbol...]')
  const ts = compiler()
  const sf = parse(ts, file)
  const index = new Map()
  for (const stmt of sf.statements) {
    const nodes = ts.isVariableStatement(stmt) ? stmt.declarationList.declarations : [stmt]
    for (const node of nodes) {
      if (!node.name || !ts.isIdentifier(node.name)) continue
      const name = node.name.text
      const [start, end] = range(sf, stmt)
      index.set(name, [index.get(name)?.[0] ?? start, end])
    }
  }
  for (const name of symbols.length ? symbols : index.keys()) {
    check(index.has(name), 'Missing symbol in ' + file + ': ' + name)
    console.log(file + ':' + index.get(name).join('-') + '  ' + name)
  }
}

// Show written declarations. Do not guess inferred types or copy implementation bodies.
function signature(ts, sf, stmt) {
  const before = (node, end) => sf.text.slice(node.getStart(sf), end).trim()
  if (ts.isFunctionDeclaration(stmt) && stmt.body) return before(stmt, stmt.body.getStart(sf))
  if (ts.isVariableStatement(stmt)) {
    return stmt.declarationList.declarations.map(d => {
      const value = d.initializer
      const name = d.name.getText(sf)
      if (d.type) return name + ': ' + d.type.getText(sf)
      if (value && (ts.isArrowFunction(value) || ts.isFunctionExpression(value))) {
        return name + ' = ' + before(value, value.body.getStart(sf)) + ' ...'
      }
      return name + ' (inferred)'
    }).join('\n')
  }
  if (ts.isClassDeclaration(stmt)) return before(stmt, stmt.members.pos) + ' ... }'
  if (ts.isModuleDeclaration(stmt) && stmt.body) return before(stmt, stmt.body.getStart(sf)) + ' { ... }'
  if (ts.isExportAssignment(stmt)) return before(stmt, stmt.expression.getStart(sf)) + ' ...'
  return stmt.getText(sf)
}

function exportsOf(args) {
  const limit = args[0] === '--max-lines' ? Number(args.splice(0, 2)[1]) : 60
  check(args.length && Number.isSafeInteger(limit) && limit > 0, 'Usage: exports [--max-lines N] <file...>')
  const ts = compiler()
  const lines = []
  for (const file of args) {
    const sf = parse(ts, file)
    lines.push('### ' + file)
    for (const stmt of sf.statements) {
      const exported = stmt.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)
      if (!exported && !ts.isExportDeclaration(stmt) && !ts.isExportAssignment(stmt)) continue
      lines.push('// L' + range(sf, stmt).join('-'), ...signature(ts, sf, stmt).split(/\r?\n/))
    }
  }
  if (lines.length > limit) lines.splice(limit - 1, Infinity, '// ... truncated')
  console.log(lines.join('\n'))
}

function nearestProject(file) {
  let dir = path.posix.dirname(file)
  while (dir !== '.') {
    const candidate = dir + '/tsconfig.json'
    if (fs.existsSync(candidate)) return candidate
    dir = path.posix.dirname(dir)
  }
  return 'tsconfig.json'
}

function checkTs(args) {
  const explicit = ['-p', '--project'].includes(args[0]) ? args.splice(0, 2)[1] : undefined
  check(args.length, 'Usage: check-ts [--project tsconfig.json] <file...>')
  for (const file of args) safe(file)
  const projects = new Set(args.map(nearestProject))
  check(explicit || projects.size === 1, 'Run once per tsconfig or pass --project')
  const config = explicit ?? [...projects][0]
  safe(config)
  const ts = compiler(path.dirname(path.resolve(config)))
  const failOnErrors = diagnostics => {
    if (!diagnostics.length) return
    throw new Error(ts.formatDiagnostics(diagnostics, {
      getCanonicalFileName: f => f, getCurrentDirectory: () => root, getNewLine: () => '\n'
    }).trim())
  }
  const parsed = ts.getParsedCommandLineOfConfigFile(path.resolve(config), { noEmit: true, noCheck: false }, {
    ...ts.sys, onUnRecoverableConfigFileDiagnostic: d => failOnErrors([d])
  })
  failOnErrors(parsed.errors)
  const program = ts.createProgram({
    rootNames: parsed.fileNames, options: parsed.options, projectReferences: parsed.projectReferences
  })
  failOnErrors([...program.getOptionsDiagnostics(), ...program.getGlobalDiagnostics()])
  const diagnostics = []
  for (const file of args) {
    const sf = program.getSourceFile(path.resolve(file))
    check(sf && fs.existsSync(file), file + ' is missing or outside ' + config)
    diagnostics.push(...program.getSyntacticDiagnostics(sf), ...program.getSemanticDiagnostics(sf))
  }
  failOnErrors(diagnostics)
  console.log(`Checked ${args.length} file(s) in ${config}. Other files were not checked for errors.`)
}

const commands = {
  'init-map': initMap, 'check-map': checkMap, 'validate-plan': validatePlan,
  'check-ts': checkTs, anchors, exports: exportsOf
}
try {
  const [command, ...args] = process.argv.slice(2)
  check(Object.hasOwn(commands, command), 'Expected: ' + Object.keys(commands).join(' | '))
  commands[command](args)
} catch (e) {
  console.error('ctx: ' + e.message)
  process.exitCode = 1
}
