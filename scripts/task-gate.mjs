#!/usr/bin/env node
// Node 20+ and Git. Zero-dependency cryptographic DAG execution gate for execute-plan.
// Run from the repository root. One orchestrator per checkout.

import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'

const [cmd, arg, ...args] = process.argv.slice(2)

const check = (ok, msg) => { if (!ok) throw new Error(msg) }
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const hash = (x) => createHash('sha256').update(x).digest('hex')
const equal = (x, y) => JSON.stringify(x) === JSON.stringify(y)
const unique = (a) => [...new Set(a)]
const emit = (value) => process.stdout.write(JSON.stringify(value, null, 2) + '\n')
const exists = (p) => fs.lstatSync(p, { throwIfNoEntry: false })
const sensitive = (p) => p.split('/').some((x) => /^\.env/i.test(x) && x !== '.env-example' && x !== '.env.schema')
const list = (x) => x.split('\0').filter(Boolean)
const validId = (x) => typeof x === 'string' && /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(x)
const asArgv = (v, allowEmpty = false) =>
  Array.isArray(v) && (allowEmpty || v.length > 0) && v.every((x) => typeof x === 'string' && x.length > 0)
const allFiles = (ts) => unique(ts.flatMap((t) => t.files))
const byId = (t) => t.id

const RE_BYPASS = /@ts-ignore|@ts-nocheck|@ts-expect-error|eslint-disable|biome-ignore|nolint|type:\s*ignore|# noqa/
const RE_SKIP = /\.(skip|only)\(|(^|[^A-Za-z0-9_])(xit|xdescribe|xtest|fit|fdescribe)\(|@pytest\.mark\.skip|t\.Skip\(/
const RE_TAUT = /expect\(true\)\.toBe\(true\)|expect\(1\)\.toBe\(1\)|assert\.ok\(true\)|assert True/
const RE_ASSERT = /expect\(|assert|should\.|toEqual|toBe|toThrow|rejects|resolves/
const RE_SHELL_BIN = /(?:^|[\\/])(sh|bash|zsh|dash|ksh|fish|cmd(?:\.exe)?|powershell(?:\.exe)?|pwsh(?:\.exe)?)$/i
const RE_SHELL_EVAL = /^(?:-[a-z]*c[a-z]*|\/c|-command|-encodedcommand|-enc)$/i
const RE_FIREWALL = /(\.agents\/dev\/|docs\/plans\/|\bof\s+\d+\s+tasks?\b|\btotal\s+tasks?\b|\bmaster\s+plan\b)/i

const CARD_FIELDS = [
  'Task ID',
  'Orientation (context only)',
  'Objective & acceptance criteria',
  'Upstream contracts',
  'Read first',
  'Allowed write-set',
  'Do not touch',
  'Known pitfall',
  'Local check'
]

function git(...v) {
  const r = spawnSync('git', ['--literal-pathspecs', ...v], {
    encoding: 'utf8',
    maxBuffer: 64 << 20
  })
  if (r.error) throw r.error
  check(
    r.status === 0 || (v.includes('--no-index') && r.status === 1),
    (r.stderr || 'Git error').trim()
  )
  return r.stdout
}

function assertSafeCommand(argv, label) {
  if (!argv.length) return
  const hasEval = argv.slice(1).some((a) => RE_SHELL_EVAL.test(a))
  check(!(RE_SHELL_BIN.test(argv[0]) && hasEval), `Shell wrapper forbidden in ${label}: ${argv.join(' ')}`)
}

function runCheck(argv, label) {
  if (!argv.length) return { skipped: true, ms: 0 }
  assertSafeCommand(argv, label)
  const t0 = Date.now()
  const r = spawnSync(argv[0], argv.slice(1), {
    encoding: 'utf8',
    maxBuffer: 32 << 20,
    shell: false
  })
  const ms = Date.now() - t0
  if (r.error) throw r.error
  if (r.status !== 0) {
    const combined = [r.stdout, r.stderr].filter(Boolean).join('\n').trim()
    if (combined) {
      const tail = combined.split('\n').slice(-120).join('\n')
      process.stderr.write(`--- ${label} output (tail) ---\n${tail}\n---\n`)
    }
    throw new Error(`CHECK_FAILED ${label} exit=${r.status ?? r.signal}`)
  }
  return { exit: 0, ms }
}

function safe(p) {
  check(
    typeof p === 'string' &&
      p.length > 0 &&
      !/[\x00-\x1f\\*?{}]/.test(p) &&
      !sensitive(p) &&
      p.split('/').every((x) => x && x !== '.' && x !== '..' && !/^\.git$/i.test(x)),
    'Expected exact, safe relative file path: ' + p
  )

  let part = ''
  for (const segment of p.split('/')) {
    part = part ? part + '/' + segment : segment
    const st = exists(part)
    check(
      !st || (part === p ? st.isFile() : st.isDirectory()),
      'Unsafe file or symlink: ' + part
    )
  }
}

function visible(files) {
  for (const p of files) safe(p)

  const r = spawnSync('git', ['check-ignore', '--stdin', '-z'], {
    input: files.join('\0') + '\0',
    encoding: 'utf8'
  })
  if (r.error) throw r.error

  check(
    r.status === 1,
    'Ignored or invalid target: ' + (list(r.stdout || '').join(', ') || (r.stderr || '').trim() || `exit=${r.status}`)
  )
  check(
    !/^(120000|160000) /m.test(git('ls-files', '--stage', '--', ...files)),
    'Symlink or submodule forbidden'
  )
}

function validate(p) {
  check(
    validId(p.id) &&
      Array.isArray(p.tasks) &&
      p.tasks.length > 0 &&
      asArgv(p.finalCheck),
    'Invalid plan (require id, tasks[], non-empty finalCheck[])'
  )
  assertSafeCommand(p.finalCheck, 'finalCheck')
  check(
    ['none', 'per-task'].includes(p.commitMode) && [1, 2, 3, 4].includes(p.parallel),
    'Invalid settings (commitMode: none|per-task, parallel: 1..4)'
  )

  const ids = p.tasks.map(byId)
  check(ids.every(validId) && new Set(ids).size === ids.length, 'Invalid or duplicate task ID')

  const known = new Set(ids)
  for (const t of p.tasks) {
    t.needs ??= []
    t.security = Boolean(t.security)
    if (t.title !== undefined) check(typeof t.title === 'string', 'Invalid title in ' + t.id)
    check(
      Array.isArray(t.needs) && t.needs.every((x) => known.has(x)),
      'Unknown dependency in ' + t.id
    )
    check(
      asArgv(t.files) &&
        new Set(t.files).size === t.files.length &&
        asArgv(t.acceptance) &&
        t.acceptance.every((x) => x.trim().length > 0) &&
        asArgv(t.check, true),
      'Missing or invalid files, acceptance, or check for ' + t.id
    )
    assertSafeCommand(t.check, 'check for ' + t.id)
  }

  visible(allFiles(p.tasks))

  const visited = new Set()
  while (visited.size < ids.length) {
    const n = visited.size
    for (const t of p.tasks) {
      if (t.needs.every((x) => visited.has(x))) visited.add(t.id)
    }
    check(n !== visited.size, 'Dependency cycle detected')
  }
}

function filesOverlap(a, b) {
  return a.some((x) => b.some((y) => x === y || x.startsWith(y + '/') || y.startsWith(x + '/')))
}

function reaches(byIdMap, startId, targetId, seen = new Set()) {
  if (startId === targetId) return true
  if (seen.has(startId)) return false
  seen.add(startId)
  const t = byIdMap.get(startId)
  return t ? t.needs.some((n) => reaches(byIdMap, n, targetId, seen)) : false
}

function planWaves(plan) {
  const done = new Set()
  const waves = []
  while (done.size < plan.tasks.length) {
    const eligible = plan.tasks.filter(
      (t) => !done.has(t.id) && t.needs.every((id) => done.has(id))
    )
    const wave = []
    for (const t of eligible) {
      const conflict = wave.some((w) => filesOverlap(w.files, t.files))
      if (!conflict && wave.length < plan.parallel) wave.push(t)
    }
    check(wave.length > 0, 'Unable to schedule ready tasks')
    waves.push(wave.map(byId))
    for (const t of wave) done.add(t.id)
  }

  const warnings = []
  const map = new Map(plan.tasks.map((t) => [t.id, t]))
  for (let i = 0; i < plan.tasks.length; i++) {
    for (let j = i + 1; j < plan.tasks.length; j++) {
      const a = plan.tasks[i]
      const b = plan.tasks[j]
      if (filesOverlap(a.files, b.files) && !reaches(map, a.id, b.id) && !reaches(map, b.id, a.id)) {
        warnings.push({
          kind: 'unordered_overlap',
          tasks: [a.id, b.id],
          detail: 'Overlapping files without a needs edge; waves will serialize them'
        })
      }
    }
  }
  return { waves, warnings }
}

function validateCards(cardsPath, tasks) {
  check(fs.existsSync(cardsPath), 'Cards file not found: ' + cardsPath)
  const raw = fs.readFileSync(cardsPath, 'utf8').replace(/\r\n/g, '\n').trim()
  check(raw.length > 0, 'Cards file is empty')
  check(!/^```/m.test(raw), 'Code fences forbidden in cards file')
  check(raw.startsWith('Task ID:'), 'Cards file must start with "Task ID:"')

  const taskMap = new Map(tasks.map((t) => [t.id, t]))
  const blocks = raw.split(/\n(?=Task ID:)/)
  const seen = new Set()
  const warnings = []

  for (let idx = 0; idx < blocks.length; idx++) {
    const lines = blocks[idx].trim().split('\n')
    const found = []
    let current = null

    for (const line of lines) {
      const matched = CARD_FIELDS.find((f) => line.startsWith(f + ':'))
      if (matched) {
        current = { name: matched, lines: [line.slice(matched.length + 1).trim()] }
        found.push(current)
      } else {
        check(current, `Unexpected line before field label in card #${idx + 1}`)
        current.lines.push(line)
      }
    }

    check(
      found.length === CARD_FIELDS.length &&
        found.every((f, i) => f.name === CARD_FIELDS[i]),
      `Card #${idx + 1} must contain exact 9 fields in order: ${CARD_FIELDS.join(', ')}`
    )

    const fields = Object.fromEntries(
      found.map((f) => [f.name, f.lines.join('\n').trim()])
    )
    const tid = fields['Task ID']
    check(taskMap.has(tid), `Unknown Task ID in cards: ${tid}`)
    check(!seen.has(tid), `Duplicate card for Task ID: ${tid}`)
    seen.add(tid)

    for (const name of CARD_FIELDS) {
      check(fields[name].length > 0, `Empty field "${name}" in card ${tid}`)
    }

    for (const fName of ['Orientation (context only)', 'Objective & acceptance criteria']) {
      const m = fields[fName].match(RE_FIREWALL)
      check(!m, `Firewall leak in card ${tid} (${fName}): ${m?.[0]}`)
    }

    const wsRaw = fields['Allowed write-set']
    check(!wsRaw.includes('\n'), `Allowed write-set in card ${tid} must be a single-line JSON array`)
    let ws
    try {
      ws = JSON.parse(wsRaw)
    } catch {
      throw new Error(`Invalid JSON in Allowed write-set for card ${tid}`)
    }
    check(
      Array.isArray(ws) &&
        ws.every((x) => typeof x === 'string') &&
        new Set(ws).size === ws.length,
      `Allowed write-set in card ${tid} must be a unique string array`
    )
    const expected = [...taskMap.get(tid).files].sort()
    const actual = [...ws].sort()
    check(
      equal(actual, expected),
      `Write-set mismatch in card ${tid} (card=${JSON.stringify(actual)} manifest=${JSON.stringify(expected)})`
    )

    if (fields['Known pitfall'] !== 'None') {
      warnings.push({
        kind: 'non_empty_pitfall',
        task: tid,
        detail: 'Known pitfall is not "None" (expected "None" on initial plan cards)'
      })
    }
  }

  const missing = tasks.map(byId).filter((id) => !seen.has(id))
  check(!missing.length, `Missing cards for tasks: ${missing.join(', ')}`)
  return { count: seen.size, warnings }
}

function snapshot() {
  const files = []
  const raw = list(git('status', '--porcelain=v1', '-z', '--no-renames', '-uall'))

  for (const line of raw.sort()) {
    const p = line.slice(3)
    let parent = path.dirname(p)
    while (parent !== '.') {
      check(!exists(parent)?.isSymbolicLink(), 'Unsafe symlink parent: ' + parent)
      parent = path.dirname(parent)
    }

    const st = exists(p)
    const meta = !st
      ? 'missing'
      : st.mode + '/' + (
          sensitive(p) || !st.isFile()
            ? [st.size, st.mtimeMs, st.ctimeMs].join('/')
            : hash(fs.readFileSync(p))
        )

    files.push([p, line.slice(0, 2) + meta])
  }

  return {
    head: git('rev-parse', 'HEAD').trim(),
    branch: git('rev-parse', '--abbrev-ref', 'HEAD').trim(),
    index: git('write-tree').trim(),
    files: Object.fromEntries(files)
  }
}

function changed(a, b) {
  return unique([...Object.keys(a.files), ...Object.keys(b.files)])
    .filter((p) => a.files[p] !== b.files[p])
    .sort()
}

function unchanged(a, b, label = 'DRIFT') {
  check(
    equal(a, b),
    `${label}: HEAD, branch, index, or files changed unexpectedly: ${changed(a, b).join(', ')}`
  )
}

function backup(dir, files, before, original) {
  for (const p of files) {
    safe(p)
    if (!Object.hasOwn(before.files, p) || !exists(p)) continue

    const dst = path.join(dir, p)
    fs.mkdirSync(path.dirname(dst), { recursive: true, mode: 0o700 })

    const first = original && path.join(original, p)
    if (
      first &&
      exists(first) &&
      fs.statSync(first).mode === fs.statSync(p).mode &&
      hash(fs.readFileSync(first)) === hash(fs.readFileSync(p))
    ) {
      fs.linkSync(first, dst)
      continue
    }

    fs.copyFileSync(p, dst, fs.constants.COPYFILE_EXCL)
    fs.chmodSync(dst, fs.statSync(p).mode & 0o777)
  }
}

function diffFile(p, before, dir) {
  safe(p)
  const opts = ['diff', '--no-ext-diff', '--no-textconv', '--no-renames']

  if (!Object.hasOwn(before.files, p) && git('ls-tree', before.head, '--', p)) {
    return git(...opts, before.head, '--', p)
  }

  const old = path.join(dir, p)
  const a = exists(old) ? old : '/dev/null'
  const b = exists(p) ? p : '/dev/null'
  return a === b ? '' : git(...opts, '--no-index', '--', a, b)
}

function auditFileDiff(text, filePath, taskId) {
  const warnings = []
  let added = 0
  let removed = 0
  let bypass = 0
  let skips = 0
  let taut = 0
  let addA = 0
  let delA = 0
  const isTest = /(test|spec)/i.test(filePath)

  if (/^Binary files .* differ$/m.test(text)) {
    warnings.push({ task: taskId, path: filePath, kind: 'binary', detail: 'binary file modified' })
  }

  for (const line of text.split('\n')) {
    if (line.startsWith('+') && !line.startsWith('+++ ')) {
      added++
      if (RE_BYPASS.test(line)) bypass++
      if (RE_SKIP.test(line)) skips++
      if (RE_TAUT.test(line)) taut++
      if (isTest && RE_ASSERT.test(line)) addA++
    } else if (line.startsWith('-') && !line.startsWith('--- ')) {
      removed++
      if (isTest && RE_ASSERT.test(line)) delA++
    }
  }

  if (bypass) warnings.push({ task: taskId, path: filePath, kind: 'suppression', detail: `${bypass} type/lint suppression(s) added` })
  if (skips) warnings.push({ task: taskId, path: filePath, kind: 'skipped_test', detail: `${skips} skipped/focused test(s) added` })
  if (taut) warnings.push({ task: taskId, path: filePath, kind: 'tautology', detail: `${taut} tautological assertion(s) added` })
  if (isTest && delA > addA) warnings.push({ task: taskId, path: filePath, kind: 'assertion_drop', detail: `net assertion drop (-${delA}/+${addA})` })

  return { added, removed, warnings }
}

function auditScope(entries, before, dir) {
  let filesChanged = 0
  let added = 0
  let removed = 0
  const linesByTask = new Map()
  const warnings = []

  for (const { taskId, path: p } of entries) {
    const text = diffFile(p, before, dir)
    if (!text) continue
    filesChanged++
    const res = auditFileDiff(text, p, taskId)
    added += res.added
    removed += res.removed
    linesByTask.set(taskId, (linesByTask.get(taskId) ?? 0) + res.added + res.removed)
    warnings.push(...res.warnings)
  }

  for (const [taskId, lines] of linesByTask) {
    if (lines > 300) {
      warnings.push({ task: taskId, path: '*', kind: 'large_diff', detail: `${lines} changed lines` })
    }
  }

  return { stats: { filesChanged, added, removed, diffLines: added + removed }, warnings }
}

function ready(s) {
  return s.plan.tasks.filter(
    (t) => !s.done.includes(t.id) && !s.paused.includes(t.id) && t.needs.every((id) => s.done.includes(id))
  )
}

function choose(s, requested) {
  const wave = []
  const eligible = ready(s)
  const pool = requested.length ? requested.map((id) => eligible.find((t) => t.id === id)) : eligible

  for (const t of pool) {
    check(t, 'Task not ready')
    const conflict = filesOverlap(allFiles(wave), t.files)
    if (conflict || wave.length >= s.plan.parallel) {
      check(!requested.length, 'Conflicting tasks or parallel limit exceeded')
    } else {
      wave.push(t)
    }
  }

  check(wave.length > 0, 'No ready tasks')
  return wave
}

function inspect(s) {
  const now = snapshot()
  const before = s.before

  check(
    now.head === before.head && now.branch === before.branch && now.index === before.index,
    'DRIFT: unexpected HEAD, branch, or index change'
  )

  const paths = allFiles(s.wave)
  visible(paths)

  const delta = changed(before, now)
  const outside = delta.filter((p) => !paths.includes(p))
  check(!outside.length, 'OUT_OF_SCOPE: ' + outside.join(', '))

  const files = Object.fromEntries(s.wave.map((t) => [t.id, delta.filter((p) => t.files.includes(p))]))
  return { now, files, token: hash(JSON.stringify(now)) }
}

function summary(s) {
  const pending = s.plan.tasks.map(byId).filter((id) => !s.done.includes(id))
  const eligible = ready(s).map(byId)
  return {
    id: s.plan.id,
    done: s.done,
    active: s.wave.map(byId),
    batchVerified: s.wave.length ? Boolean(s.verified) : null,
    ready: s.wave.length ? [] : eligible,
    paused: s.paused,
    waiting: pending.filter((id) => !eligible.includes(id) && !s.paused.includes(id)),
    final: s.final ?? null,
    commits: s.commits
  }
}

function commitMessage(s, t) {
  const short = (t.title || t.id).replace(/\s+/g, ' ').trim()
  return ['main', 'master'].includes(s.before.branch)
    ? (t.title ? short : `plan(${s.plan.id}): ${t.id}`)
    : `wip(${t.id}): ${short}`
}

function acquireLock(lockPath) {
  try {
    fs.writeFileSync(lockPath, String(process.pid), { flag: 'wx', mode: 0o600 })
  } catch (err) {
    if (err.code === 'EEXIST') {
      const pid = fs.existsSync(lockPath) ? fs.readFileSync(lockPath, 'utf8').trim() : 'unknown'
      throw new Error(`LOCKED: active or stale gate lock (pid=${pid}, path=${lockPath})`)
    }
    throw err
  }
}

function main() {
  check(
    cmd && arg && !git('rev-parse', '--show-prefix').trim(),
    'Run from repository root: task-gate.mjs <validate|init|status|begin|audit|diff|verify|settle|restore|pause|resume|extend|final> PLAN_OR_ID [args...]'
  )

  if (cmd === 'validate') {
    const plan = { parallel: 2, commitMode: 'per-task', ...read(path.resolve(arg)) }
    validate(plan)
    const { waves, warnings } = planWaves(plan)
    let cardsValidated = 0
    if (args[0]) {
      const res = validateCards(path.resolve(args[0]), plan.tasks)
      cardsValidated = res.count
      warnings.push(...res.warnings)
    }
    return emit({
      valid: true,
      id: plan.id,
      taskCount: plan.tasks.length,
      cardsValidated,
      waves,
      warnings
    })
  }

  const isInit = cmd === 'init'
  const plan = isInit ? { parallel: 2, commitMode: 'per-task', ...read(path.resolve(arg)) } : null
  const id = isInit ? plan.id : arg
  check(validId(id), 'Invalid run ID')

  const dir = path.resolve(git('rev-parse', '--git-path', 'execute-plan').trim(), id)
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })

  const file = path.join(dir, 'run.json')
  const lock = path.join(dir, 'lock')
  const baseline = path.join(dir, 'baseline')

  acquireLock(lock)
  try {
    let s
    const save = () => {
      fs.writeFileSync(file + '.tmp', JSON.stringify(s, null, 2) + '\n', { mode: 0o600 })
      fs.renameSync(file + '.tmp', file)
    }

    if (isInit) {
      check(!exists(file), 'Run already exists. Use status.')
      validate(plan)

      const before = snapshot()
      const overlap = allFiles(plan.tasks).filter((p) => Object.hasOwn(before.files, p))

      check(
        !overlap.length || (args.includes('--allow-dirty') && plan.commitMode === 'none'),
        'LOCAL_CHANGES: ' + overlap.join(', ')
      )

      if (plan.commitMode === 'per-task') {
        check(before.branch !== 'HEAD', 'Detached HEAD unsupported for per-task commits')
        check(
          !['main', 'master'].includes(before.branch) || args.includes('--allow-main'),
          'Refusing per-task commits on main/master without --allow-main'
        )
        check(before.index === git('rev-parse', 'HEAD^{tree}').trim(), 'Existing staged changes in index')
      }

      backup(baseline, overlap, before)
      unchanged(before, snapshot())

      s = { plan, base: before, before, done: [], wave: [], paused: [], commits: [], round: 0 }
      save()
      return emit(summary(s))
    }

    check(exists(file), 'Unknown run ID: ' + id)
    s = read(file)
    const inWave = s.wave.length > 0
    const snapDir = () => path.join(dir, 'wave-' + s.round)

    if (cmd === 'status') {
      if (inWave) {
        const { now, files, token } = inspect(s)
        emit({ ...summary(s), batchVerified: equal(s.verified?.now, now), changes: files, token })
      } else {
        unchanged(s.before, snapshot())
        emit(summary(s))
      }
      return
    }

    if (cmd === 'begin') {
      check(!inWave, 'Finish or pause active wave first')
      unchanged(s.before, snapshot())

      s.wave = choose(s, args)
      const paths = allFiles(s.wave)
      visible(paths)

      s.round++
      backup(snapDir(), paths, s.before, baseline)
      unchanged(s.before, snapshot())

      delete s.final
      save()
      return emit(s.wave)
    }

    if (cmd === 'audit') {
      if (inWave) {
        const { files, token } = inspect(s)
        const entries = s.wave.flatMap((t) => files[t.id].map((p) => ({ taskId: t.id, path: p })))
        const { stats, warnings } = auditScope(entries, s.before, snapDir())
        return emit({ files, stats, warnings, token })
      }
      unchanged(s.before, snapshot())
      const entries = allFiles(s.plan.tasks).map((p) => ({ taskId: 'run', path: p }))
      const { stats, warnings } = auditScope(entries, s.base, baseline)
      return emit({ stats, warnings })
    }

    if (cmd === 'diff') {
      if (inWave) {
        const { files } = inspect(s)
        const taskFilter = args[0]
        if (taskFilter) {
          check(Object.hasOwn(files, taskFilter), 'Task not in active wave: ' + taskFilter)
          for (const p of files[taskFilter]) process.stdout.write(diffFile(p, s.before, snapDir()))
        } else {
          for (const p of Object.values(files).flat()) process.stdout.write(diffFile(p, s.before, snapDir()))
        }
        return
      }
      unchanged(s.before, snapshot())
      for (const p of allFiles(s.plan.tasks)) process.stdout.write(diffFile(p, s.base, baseline))
      return
    }

    if (cmd === 'resume') {
      check(!inWave && s.paused.includes(args[0]), 'Expected a paused task and no active wave')
      unchanged(s.before, snapshot())
      s.paused = s.paused.filter((x) => x !== args[0])
    } else if (cmd === 'extend') {
      check(!inWave, 'Finish active wave before extending')
      unchanged(s.before, snapshot())

      const extra = read(path.resolve(args[0]))
      check(Array.isArray(extra) && extra.length > 0, 'Expected a non-empty JSON task array')

      for (const p of allFiles(extra)) {
        check(
          !Object.hasOwn(s.base.files, p) || allFiles(s.plan.tasks).includes(p),
          'New target has pre-existing local changes: ' + p
        )
      }
      s.plan.tasks.push(...extra)
      validate(s.plan)
      delete s.final
    } else if (cmd === 'restore' || cmd === 'pause') {
      check(inWave && s.wave.some((t) => t.id === args[0]), 'Expected active task ID')
      const { files, token } = inspect(s)
      const paths = files[args[0]]

      if (cmd === 'restore') {
        check(args[1] === token, 'Stale or missing token. Run audit/diff before restore.')
        for (const p of paths) {
          safe(p)
          const old = path.join(snapDir(), p)
          if (exists(old)) {
            fs.mkdirSync(path.dirname(p), { recursive: true })
            fs.copyFileSync(old, p)
            fs.chmodSync(p, fs.statSync(old).mode & 0o777)
          } else if (!Object.hasOwn(s.before.files, p) && git('ls-tree', s.before.head, '--', p)) {
            git('restore', '--source=' + s.before.head, '--worktree', '--', p)
          } else if (exists(p)) {
            fs.unlinkSync(p)
          }
        }
        check(!inspect(s).files[args[0]].length, 'Incomplete recovery. Stop and inspect.')
      } else {
        check(!paths.length, 'Pause requires zero residual edits for ' + args[0])
        s.paused.push(args[0])
        s.wave = s.wave.filter((t) => t.id !== args[0])
      }
      delete s.verified
    } else if (cmd === 'verify') {
      check(inWave, 'No active wave')
      delete s.verified
      save()

      const { now, files, token } = inspect(s)
      const receipts = JSON.parse(args[0] ?? '{}')

      check(
        equal(Object.keys(receipts).sort(), s.wave.map(byId).sort()),
        'Missing or extra task receipts'
      )
      for (const t of s.wave) {
        const reported = receipts[t.id]
        check(
          Array.isArray(reported) && equal([...reported].sort(), files[t.id]),
          `RECEIPT_MISMATCH ${t.id} (reported=${JSON.stringify(reported)} actual=${JSON.stringify(files[t.id])})`
        )
      }

      const checks = {}
      for (const t of s.wave) {
        checks[t.id] = runCheck(t.check, t.id)
        unchanged(now, snapshot(), `CHECK_MUTATED_REPO (${t.id})`)
      }

      const entries = s.wave.flatMap((t) => files[t.id].map((p) => ({ taskId: t.id, path: p })))
      const { stats, warnings } = auditScope(entries, s.before, snapDir())

      s.verified = { now, files }
      save()
      return emit({ ...summary(s), files, checks, stats, warnings, token })
    } else if (cmd === 'settle') {
      check(inWave && s.verified, 'Run verify before settle')
      unchanged(s.verified.now, inspect(s).now)

      if (s.plan.commitMode === 'per-task') {
        while (s.wave.length) {
          const t = s.wave[0]
          const paths = [...s.verified.files[t.id]].sort()
          const expected = s.verified.now

          unchanged(expected, inspect(s).now)
          if (paths.length) {
            git('add', '--', ...paths)
            git('commit', '--only', '-m', commitMessage(s, t), '--', ...paths)

            const head = git('rev-parse', 'HEAD').trim()
            const index = git('rev-parse', 'HEAD^{tree}').trim()
            const committed = list(git('diff', '--name-only', '--no-renames', '-z', s.before.head, head)).sort()

            check(equal(committed, paths), 'Unexpected commit contents. Stop and inspect.')
            for (const p of paths) delete expected.files[p]
            Object.assign(expected, { head, index })
            Object.assign(s.before, { head, index })
            unchanged(expected, snapshot())
            s.commits.push({ id: t.id, head })
          }

          s.done.push(t.id)
          s.wave.shift()
          if (s.wave.length) save()
        }
      } else {
        s.done.push(...s.wave.map(byId))
        s.before = s.verified.now
        s.wave = []
      }
      delete s.verified
    } else if (cmd === 'final') {
      check(!inWave && !s.paused.length && s.done.length === s.plan.tasks.length, 'Incomplete plan')
      unchanged(s.before, snapshot())

      delete s.final
      save()

      const finalCheck = runCheck(s.plan.finalCheck, 'final')
      unchanged(s.before, snapshot(), 'CHECK_MUTATED_REPO (final)')

      const entries = allFiles(s.plan.tasks).map((p) => ({ taskId: 'run', path: p }))
      const { stats, warnings } = auditScope(entries, s.base, baseline)
      const securityTouched = s.plan.tasks.some((t) => t.security)
      const reviewMetrics = {
        ...stats,
        securityTouched,
        warnings,
        autoReviewTriggered: stats.filesChanged >= 4 || stats.diffLines >= 200 || securityTouched
      }

      s.final = hash(JSON.stringify([s.plan, s.before]))
      save()
      return emit({ ...summary(s), finalCheck, reviewMetrics })
    } else {
      throw new Error('Unknown command: ' + cmd)
    }

    save()
    if (inWave && !s.wave.length && Number.isSafeInteger(s.round)) {
      fs.rmSync(snapDir(), { recursive: true, force: true })
    }
    emit(summary(s))
  } finally {
    fs.unlinkSync(lock)
  }
}

try {
  main()
} catch (e) {
  process.stderr.write((e?.message || String(e)) + '\n')
  process.exitCode = 1
}
