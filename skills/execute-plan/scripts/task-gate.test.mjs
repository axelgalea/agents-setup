#!/usr/bin/env node
// Run locally with: node --test scripts/task-gate.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const GATE = fileURLToPath(new URL('./task-gate.mjs', import.meta.url))
const NODE = process.execPath

function setupRepo(t, { branch = 'feat/test' } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'task-gate-repo-'))
  const ext = fs.mkdtempSync(path.join(os.tmpdir(), 'task-gate-ext-'))
  t.after(() => {
    fs.rmSync(root, { recursive: true, force: true })
    fs.rmSync(ext, { recursive: true, force: true })
  })

  const runGit = (...args) => {
    const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    return r.stdout
  }

  runGit('init', '-b', 'main')
  runGit('config', 'user.email', 'test@example.com')
  runGit('config', 'user.name', 'Test User')
  fs.mkdirSync(path.join(root, 'src'), { recursive: true })
  fs.writeFileSync(path.join(root, '.gitignore'), 'ignored.txt\n')
  fs.writeFileSync(path.join(root, 'src/a.js'), 'export const a = 1\n')
  fs.writeFileSync(path.join(root, 'src/old.js'), 'export const old = true\n')
  fs.writeFileSync(path.join(root, 'README.md'), '# Repo\n')
  runGit('add', '.')
  runGit('commit', '-m', 'init')
  if (branch !== 'main') runGit('checkout', '-b', branch)

  const gate = (...args) => spawnSync(NODE, [GATE, ...args], { cwd: root, encoding: 'utf8' })
  const gateJson = (...args) => {
    const r = gate(...args)
    assert.equal(r.status, 0, `gate failed: ${r.stderr}`)
    return JSON.parse(r.stdout)
  }

  const writePlan = (plan, name = 'plan.json') => {
    const p = path.join(ext, name)
    fs.writeFileSync(p, JSON.stringify(plan, null, 2))
    return p
  }

  const writeCards = (text, name = 'cards.txt') => {
    const p = path.join(ext, name)
    fs.writeFileSync(p, text)
    return p
  }

  return { root, ext, runGit, gate, gateJson, writePlan, writeCards }
}

function makeCard(id, files, overrides = {}) {
  const fields = {
    'Task ID': id,
    'Orientation (context only)': `Implement ${id} safely.`,
    'Objective & acceptance criteria': `Deliver ${id} with verified output.`,
    'Upstream contracts': 'None',
    'Read first': files[0],
    'Allowed write-set': JSON.stringify(files),
    'Do not touch': 'README.md',
    'Known pitfall': 'None',
    'Local check': 'Orchestrator-only',
    ...overrides
  }
  return Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join('\n')
}

test('validate: checks external manifest + cards without mutating .git/execute-plan', (t) => {
  const { root, gateJson, writePlan, writeCards } = setupRepo(t)
  const plan = {
    id: 'plan-valid',
    parallel: 2,
    commitMode: 'per-task',
    finalCheck: [NODE, '-e', 'process.exit(0)'],
    tasks: [
      {
        id: 'T1',
        title: 'Update a',
        needs: [],
        files: ['src/a.js'],
        acceptance: ['a updated'],
        check: [NODE, '-e', 'process.exit(0)'],
        security: false
      },
      {
        id: 'T2',
        title: 'Create dynamic route and env example',
        needs: [],
        files: ['src/routes/[id]/page.js', '.env-example', '.env.schema'],
        acceptance: ['route added'],
        check: [],
        security: false
      },
      {
        id: 'T3',
        title: 'Remove old module',
        needs: ['T1'],
        files: ['src/old.js'],
        acceptance: ['old removed'],
        check: [],
        security: true
      }
    ]
  }
  const mp = writePlan(plan)
  const cp = writeCards([
    makeCard('T1', ['src/a.js']),
    makeCard('T2', ['src/routes/[id]/page.js', '.env-example', '.env.schema']),
    makeCard('T3', ['src/old.js'])
  ].join('\n\n'))

  const out = gateJson('validate', mp, cp)
  assert.equal(out.valid, true)
  assert.equal(out.cardsValidated, 3)
  assert.deepEqual(out.waves, [['T1', 'T2'], ['T3']])
  assert.deepEqual(out.warnings, [])
  assert.equal(fs.existsSync(path.join(root, '.git/execute-plan')), false)
})

test('validate: rejects shell wrappers, .env secrets, globs, gitignored, cycles, firewall leaks, and bad cards', (t) => {
  const { gate, writePlan, writeCards } = setupRepo(t)
  const baseTask = {
    id: 'T1',
    title: 'Base',
    needs: [],
    files: ['src/a.js'],
    acceptance: ['ok'],
    check: [NODE, '-e', 'process.exit(0)'],
    security: false
  }
  const basePlan = {
    id: 'plan-bad',
    parallel: 2,
    commitMode: 'per-task',
    finalCheck: [NODE, '-e', 'process.exit(0)'],
    tasks: [baseTask]
  }

  // Shell wrapper
  let r = gate('validate', writePlan({ ...basePlan, finalCheck: ['sh', '-c', 'true'] }, 'sh.json'))
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /Shell wrapper forbidden/)

  // Secret .env
  r = gate('validate', writePlan({ ...basePlan, tasks: [{ ...baseTask, files: ['.env.local'] }] }, 'env.json'))
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /Expected exact, safe relative file path/)

  // Gitignored path
  r = gate('validate', writePlan({ ...basePlan, tasks: [{ ...baseTask, files: ['ignored.txt'] }] }, 'ign.json'))
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /Ignored or invalid target/)

  // Cycle
  r = gate('validate', writePlan({
    ...basePlan,
    tasks: [
      { ...baseTask, id: 'T1', needs: ['T2'] },
      { ...baseTask, id: 'T2', needs: ['T1'], files: ['src/b.js'] }
    ]
  }, 'cyc.json'))
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /Dependency cycle/)

  // Firewall leak in cards
  const mp = writePlan(basePlan, 'ok.json')
  r = gate('validate', mp, writeCards(makeCard('T1', ['src/a.js'], {
    'Orientation (context only)': 'Part 1 of 3 tasks from docs/plans/x.md'
  }), 'leak.txt'))
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /Firewall leak/)

  // Multiline write-set rejected loudly
  r = gate('validate', mp, writeCards(makeCard('T1', ['src/a.js'], {
    'Allowed write-set': '[\n  "src/a.js"\n]'
  }), 'multi.txt'))
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /single-line JSON array/)

  // Write-set mismatch rejected
  r = gate('validate', mp, writeCards(makeCard('T1', ['src/b.js']), 'mismatch.txt'))
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /Write-set mismatch/)
})

test('lifecycle: per-task commits (edit, create, delete) with untouched outside dirty file', (t) => {
  const { root, runGit, gateJson, writePlan } = setupRepo(t)
  // Unrelated dirty file outside plan must remain untouched
  fs.writeFileSync(path.join(root, 'README.md'), '# Dirty outside\n')

  const plan = {
    id: 'run-per-task',
    parallel: 2,
    commitMode: 'per-task',
    finalCheck: [NODE, '-e', 'process.exit(0)'],
    tasks: [
      {
        id: 'T1',
        title: 'Update a and add b',
        needs: [],
        files: ['src/a.js', 'src/b.js'],
        acceptance: ['a updated, b created'],
        check: [NODE, '-e', 'process.exit(0)'],
        security: false
      },
      {
        id: 'T2',
        title: 'Delete old file',
        needs: [],
        files: ['src/old.js'],
        acceptance: ['old deleted'],
        check: [],
        security: false
      }
    ]
  }
  const mp = writePlan(plan)
  gateJson('init', mp)

  const wave = gateJson('begin', 'run-per-task')
  assert.deepEqual(wave.map((x) => x.id), ['T1', 'T2'])

  fs.writeFileSync(path.join(root, 'src/a.js'), 'export const a = 2\n')
  fs.writeFileSync(path.join(root, 'src/b.js'), 'export const b = 3\n')
  fs.unlinkSync(path.join(root, 'src/old.js'))

  const ver = gateJson('verify', 'run-per-task', JSON.stringify({
    T1: ['src/a.js', 'src/b.js'],
    T2: ['src/old.js']
  }))
  assert.equal(ver.batchVerified, true)

  const settled = gateJson('settle', 'run-per-task')
  assert.deepEqual(settled.done, ['T1', 'T2'])
  assert.equal(settled.commits.length, 2)

  const fin = gateJson('final', 'run-per-task')
  assert.ok(fin.final)
  assert.equal(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), '# Dirty outside\n')
  assert.match(runGit('log', '-2', '--pretty=%s'), /wip\(T2\): Delete old file/)
})

test('guards & recovery: OUT_OF_SCOPE, CHECK_MUTATED_REPO, restore, pause, resume, extend', (t) => {
  const { root, gate, gateJson, writePlan } = setupRepo(t)
  const plan = {
    id: 'run-guards',
    parallel: 2,
    commitMode: 'none',
    finalCheck: [NODE, '-e', 'process.exit(0)'],
    tasks: [
      {
        id: 'T1',
        title: 'Mutating check guard',
        needs: [],
        files: ['src/a.js'],
        acceptance: ['ok'],
        check: [NODE, '-e', 'require("node:fs").writeFileSync("src/a.js", "mutated")'],
        security: false
      },
      {
        id: 'T2',
        title: 'Pause candidate',
        needs: [],
        files: ['src/b.js'],
        acceptance: ['b created'],
        check: [],
        security: false
      }
    ]
  }
  const mp = writePlan(plan)
  gateJson('init', mp)
  gateJson('begin', 'run-guards')

  // OUT_OF_SCOPE detection
  fs.writeFileSync(path.join(root, 'src/rogue.js'), 'x')
  let r = gate('audit', 'run-guards')
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /OUT_OF_SCOPE/)
  fs.unlinkSync(path.join(root, 'src/rogue.js'))

  // Edit T1 and T2, then test CHECK_MUTATED_REPO
  fs.writeFileSync(path.join(root, 'src/a.js'), 'export const a = 99\n')
  fs.writeFileSync(path.join(root, 'src/b.js'), 'export const b = 99\n')
  r = gate('verify', 'run-guards', JSON.stringify({ T1: ['src/a.js'], T2: ['src/b.js'] }))
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /CHECK_MUTATED_REPO/)

  // Restore T2 with token from audit, then pause T2
  const aud = gateJson('audit', 'run-guards')
  gateJson('restore', 'run-guards', 'T2', aud.token)
  assert.equal(fs.existsSync(path.join(root, 'src/b.js')), false)
  const paused = gateJson('pause', 'run-guards', 'T2')
  assert.deepEqual(paused.paused, ['T2'])
})
