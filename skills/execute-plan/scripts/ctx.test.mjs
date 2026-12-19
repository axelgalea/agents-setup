import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const ctx = fileURLToPath(new URL('./ctx.mjs', import.meta.url))
const gate = fileURLToPath(new URL('./task-gate.mjs', import.meta.url))

function fixture(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'plan-')))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const cwd = path.join(dir, 'project')
  fs.mkdirSync(cwd)
  function write(file, data) {
    const p = path.resolve(cwd, file)
    fs.mkdirSync(path.dirname(p), { recursive: true })
    fs.writeFileSync(p, typeof data === 'string' ? data : JSON.stringify(data))
    return p
  }
  function run(command, ...args) {
    const git = command === 'git'
    const r = spawnSync(git ? 'git' : process.execPath, git ? args : [command, ...args], { cwd, encoding: 'utf8' })
    if (r.error) throw r.error
    if (r.status !== 0) throw new Error(r.stderr || 'No diagnostic')
    return r.stdout
  }
  run('git', 'init', '-q', '-b', 'feature')
  run('git', 'config', 'user.name', 'Test')
  run('git', 'config', 'user.email', 'test@example.org')
  write('.gitignore', 'ignored/\nrepos/\nnode_modules/\n')
  run('git', 'add', '.gitignore')
  run('git', 'commit', '-qm', 'Baseline')
  const task = { id: 'T1', title: 'Add guide', files: ['guide.md'], check: [], needs: [], acceptance: ['Explain setup'] }
  const plan = { id: 'docs', tasks: [task], finalCheck: ['git', 'diff', '--check'] }
  const manifest = write('../manifest.json', plan)
  const card = `Task ID: T1
Orientation (context only): Guide
Objective & acceptance criteria: Explain setup
Upstream contracts: None
Read first: None
Allowed write-set: ["guide.md"]
Do not touch: None
Known pitfall: None
Local check: Orchestrator-only`
  const cards = write('../cards.txt', card)
  const validate = () => run(ctx, 'validate-plan', manifest, cards)
  return { run, write, cwd, plan, task, card, cards, manifest, validate }
}

test('validate outside the checkout, recover a bad receipt, commit and finish', t => {
  const { run, write, manifest, validate } = fixture(t)
  assert.match(validate(), /1 task\(s\) and cards/)
  const step = (cmd, ...args) => JSON.parse(run(gate, cmd, cmd === 'init' ? manifest : 'docs', ...args))
  assert.deepEqual(step('init').ready, ['T1'])
  assert.equal(step('begin')[0].id, 'T1')
  write('guide.md', 'Setup\n')
  assert.throws(() => step('verify', '{"T1":[]}'), /RECEIPT_MISMATCH/)
  assert.throws(() => step('settle'), /Run verify/)
  assert.equal(step('verify', '{"T1":["guide.md"]}').batchVerified, true)
  assert.equal(step('settle').commits.length, 1)
  assert.equal(step('final').finalCheck.exit, 0)
  assert.deepEqual(step('status').done, ['T1'])
  assert.equal(run('git', 'status', '--porcelain'), '')
})

test('gate and preflight reject invalid manifests and unsafe targets', t => {
  const { run, write, plan, task, manifest, cwd, validate } = fixture(t)
  fs.symlinkSync('ignored', path.join(cwd, 'link'), 'dir')
  for (const bad of [
    { ...plan, finalCheck: [] }, { ...plan, parallel: 9 }, { ...plan, id: '../x' },
    ...[{ files: [] }, { acceptance: [] }, { needs: ['T1'] }, { needs: ['absent'] },
      ...['.env', 'src/.ENV.key/x', '.git/config', '../out', 'link/x', 'ignored/x', 'x/*.ts']
        .map(file => ({ files: [file] }))].map(change => ({ ...plan, tasks: [{ ...task, ...change }] }))
  ]) {
    write(manifest, bad)
    assert.throws(validate, /Invalid|Missing|Unknown|cycle|safe|Ignored/)
    assert.throws(() => run(gate, 'init', manifest), /Invalid|Missing|Unknown|cycle|safe|Ignored/)
  }
  write(manifest, { ...plan, finalCheck: ['echo', '&&'] })
  assert.throws(validate, /shell operator/)
})

test('match complete cards exactly once, including multiline bundles and literal brackets in paths', t => {
  const { write, card, cards, manifest, plan, task, validate } = fixture(t)
  for (const bad of [
    card.replace('["guide.md"]', 'invalid'), card.replace('guide.md', 'other.md'),
    card.replace('Guide', 'task 1 of 3'), card.replace('Guide', 'docs/plans/p.md'),
    card.replace('Read first: None', 'Read first:'), card.replace('Read first:', 'Local check:'),
    card + '\n' + card, card.replace('T1', 'T2')
  ]) {
    write(cards, bad)
    assert.throws(validate, /card|field|disclosure|write-set/)
  }
  const file = 'routes/[id].md'
  plan.tasks.push({ ...task, id: 'T2', files: [file], needs: ['T1'] })
  write(manifest, plan)
  write(cards, card)
  assert.throws(validate, /Missing cards/)
  write(cards, [card, card.replace('T1', 'T2').replace('guide.md', file)].join('\n\n').replaceAll('\n', '\r\n'))
  assert.match(validate(), /2 task\(s\)/)
})

test('a map without repos validates and cannot overwrite an existing map', t => {
  const { run, write } = fixture(t)
  run(ctx, 'init-map')
  run(ctx, 'check-map')
  assert.throws(() => run(ctx, 'init-map'), /EEXIST/)
  write('example.ts', 'one\n')
  write('map.md', '`example.ts:1-2`')
  assert.throws(() => run(ctx, 'check-map', 'map.md'), /invalid range/)
})

test('check nested mirror version against installed metadata, not a dependency range', t => {
  const { run, write } = fixture(t)
  const pkg = { name: 'lib', version: '2.1.0' }
  write('repos/lib/package.json', { name: 'workspace', version: '0.0.0' })
  write('repos/lib/packages/lib/package.json', pkg)
  write('repos/lib/packages/lib/src/main.ts', '')
  write('package.json', { dependencies: { lib: '^2.0.0' } })
  write('node_modules/lib/package.json', pkg)
  run(ctx, 'init-map')
  run(ctx, 'check-map')
  write('node_modules/lib/package.json', { ...pkg, version: '2.2.0' })
  assert.throws(() => run(ctx, 'check-map'), /Installed version mismatch/)
})

test('reject sensitive paths, parent links and traversal for context reads', t => {
  const { run, cwd, write } = fixture(t)
  fs.symlinkSync('src', path.join(cwd, 'linked'), 'dir')
  write('src/test.ts', 'const test = 1')
  for (const file of ['linked/test.ts', '../manifest.json', '.env.local', '.git/config']) {
    write('map.md', '`' + file + ':1-1`')
    assert.throws(() => run(ctx, 'check-map', 'map.md'), /safe/)
  }
})

test('scope TypeScript diagnostics to included files and leave no incremental output', t => {
  const { run, cwd, write } = fixture(t)
  try { createRequire(path.join(cwd, 'package.json')).resolve('typescript') }
  catch { return t.skip('Set NODE_PATH to a directory containing TypeScript to test the compiler API') }
  write('tsconfig.json', { compilerOptions: { strict: true, incremental: true, lib: ['es5'] }, include: ['src'] })
  write('src/a.ts', 'export function id(x: number) {\n  return x\n}\n')
  write('src/b.ts', 'export const b: number = "bad"')
  write('excluded.ts', 'export const c = 1')
  assert.match(run(ctx, 'anchors', 'src/a.ts', 'id'), /a.ts:1-3/)
  assert.throws(() => run(ctx, 'anchors', 'src/a.ts', 'missing'), /Missing symbol/)
  const digest = run(ctx, 'exports', 'src/a.ts')
  assert.match(digest, /function id/)
  assert.doesNotMatch(digest, /return x/)
  assert.equal(run(ctx, 'exports', '--max-lines', '2', 'src/a.ts').trim().split('\n').length, 2)
  run(ctx, 'check-ts', 'src/a.ts')
  assert.throws(() => run(ctx, 'check-ts', 'src/b.ts'), /TS2322/)
  assert.throws(() => run(ctx, 'check-ts', 'excluded.ts'), /outside/)
  assert.equal(fs.existsSync(path.join(cwd, 'tsconfig.tsbuildinfo')), false)
  write('tsconfig.json', { compilerOptions: { unknownOption: true } })
  assert.throws(() => run(ctx, 'check-ts', 'src/a.ts'), /unknownOption/)
})

test('two independent tasks unlock a dependent task in one checkout without commits', t => {
  const { run, write, plan, task, manifest, card, cards, validate } = fixture(t)
  const ids = ['T1', 'T2', 'T3']
  plan.commitMode = 'none'
  plan.parallel = 2
  plan.tasks = ids.map(id => ({
    ...task, id, files: [id + '.md'], needs: id === 'T3' ? ['T1', 'T2'] : [],
    tier: 'flash-lite', domain: 'docs', check: ['git', 'diff', '--check']
  }))
  write(manifest, plan)
  write(cards, ids.map(id => card.replace('T1', id).replace('guide.md', id + '.md')).join('\n\n'))
  validate()
  const step = (cmd, ...args) => JSON.parse(run(gate, cmd, cmd === 'init' ? manifest : 'docs', ...args))
  assert.deepEqual(step('init').ready, ['T1', 'T2'])
  assert.throws(() => step('begin', 'T3'), /not ready/)
  assert.deepEqual(step('begin').map(x => x.id), ['T1', 'T2'])
  write('T1.md', 'First\n')
  write('T2.md', 'Second\n')
  const results = step('verify', '{"T1":["T1.md"],"T2":["T2.md"]}')
  assert.equal(results.checks.T1.exit, 0)
  assert.equal(results.checks.T2.exit, 0)
  assert.deepEqual(step('settle').ready, ['T3'])
  assert.equal(step('begin')[0].id, 'T3')
  write('T3.md', 'Combined\n')
  step('verify', '{"T3":["T3.md"]}')
  assert.deepEqual(step('settle').done, ids)
  assert.equal(step('final').reviewMetrics.filesChanged, 3)
  assert.deepEqual(step('status').commits, [])
})
