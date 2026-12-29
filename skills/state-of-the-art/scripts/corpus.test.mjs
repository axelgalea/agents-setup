import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('./corpus.mjs', import.meta.url))

const finding = (id, url, extra = {}) => ({
  id,
  claim: 'Method A cuts latency by 40%',
  quote: 'latency fell by 40%',
  url,
  kind: 'paper',
  ...extra
})
const report = (lane, findings, extra = {}) => ({ lane, findings, leads: [], deadEnds: [], ...extra })
const idea = (id, basis, extra = {}) => ({
  id,
  basis,
  title: 'Try A',
  hypothesis: 'A beats B',
  experiment: 'Run both',
  metric: 'p95 ms',
  baseline: 'B',
  kill: 'less than 10% gain',
  ...extra
})

function fixture(t, { lanes, reports = {}, ideas }) {
  const run = fs.mkdtempSync(path.join(os.tmpdir(), 'sota-'))
  t.after(() => fs.rmSync(run, { recursive: true, force: true }))
  fs.mkdirSync(path.join(run, 'reports'))
  const write = (name, value) =>
    fs.writeFileSync(path.join(run, name), typeof value === 'string' ? value : JSON.stringify(value))
  if (lanes) write('lanes.json', lanes.map((id) => ({ id })))
  for (const [lane, value] of Object.entries(reports)) write(`reports/${lane}.json`, value)
  if (ideas) write('ideas.json', ideas)
  return run
}

function call(...args) {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' })
  return { status: r.status, stderr: r.stderr, json: r.stdout ? JSON.parse(r.stdout) : null }
}

test('reports: accepts a valid corpus and merges the same source across lanes', (t) => {
  const run = fixture(t, {
    lanes: ['L01', 'L02'],
    reports: {
      L01: report('L01', [finding('L01-F1', 'https://arxiv.org/pdf/2401.00001v2.pdf')], {
        leads: [{ lead: 'Smith 1998 thesis', why: 'cited twice' }]
      }),
      L02: report('L02', [
        finding('L02-F1', 'https://www.arxiv.org/abs/2401.00001?utm_source=x#s2'),
        finding('L02-F2', 'https://example.com/post/', { kind: 'blog' })
      ])
    }
  })
  const { status, json } = call('reports', run)
  assert.equal(status, 0)
  assert.equal(json.ok, true)
  assert.equal(json.findings, 3)
  assert.equal(json.uniqueUrls, 2)
  assert.deepEqual(json.sharedUrls, [{ url: 'arxiv.org/abs/2401.00001', lanes: ['L01', 'L02'] }])
  assert.deepEqual(json.kinds, { paper: 2, blog: 1 })
  assert.deepEqual(json.leads, [{ lane: 'L01', lead: 'Smith 1998 thesis', why: 'cited twice' }])
})

test('reports: lists missing, malformed and unsourced reports', (t) => {
  const run = fixture(t, {
    lanes: ['L01', 'L02', 'L03', 'L04'],
    reports: {
      L02: '{ not json',
      L03: report('L03', [finding('L01-F1', 'ftp://example.com', { quote: '' })]),
      L04: report('L04', [])
    }
  })
  const { status, json } = call('reports', run)
  assert.equal(status, 0)
  assert.equal(json.ok, false)
  assert.equal(json.usable, 0)
  assert.deepEqual(json.missing, ['L01'])
  assert.deepEqual(json.invalid.map((x) => x.lane), ['L02', 'L03', 'L04'])
  assert.equal(json.invalid[1].errors.length, 3)
})

test('reports: a lane that only found dead ends is valid and listed as empty', (t) => {
  const run = fixture(t, {
    lanes: ['L01'],
    reports: { L01: report('L01', [], { deadEnds: ['no patents before 2010'] }) }
  })
  const { json } = call('reports', run)
  assert.equal(json.ok, true)
  assert.deepEqual(json.empty, ['L01'])
})

test('reports: refuses a symlinked report', (t) => {
  const run = fixture(t, { lanes: ['L01'] })
  fs.symlinkSync(path.join(run, 'lanes.json'), path.join(run, 'reports', 'L01.json'))
  const { json } = call('reports', run)
  assert.deepEqual(json.invalid, [{ lane: 'L01', errors: ['not a regular file'] }])
})

test('ideas: flags invented findings and single-source ideas', (t) => {
  const run = fixture(t, {
    lanes: ['L01'],
    reports: {
      L01: report('L01', [
        finding('L01-F1', 'https://example.com/a'),
        finding('L01-F2', 'https://example.com/a#part-2'),
        finding('L01-F3', 'https://example.com/b')
      ])
    },
    ideas: [idea('P1', ['L01-F1', 'L01-F3']), idea('P2', ['L01-F1', 'L01-F2']), idea('P3', ['L09-F9'], { kill: '' })]
  })
  const { status, json } = call('ideas', run)
  assert.equal(status, 0)
  assert.equal(json.ok, false)
  assert.deepEqual(json.singleSource, ['P2'])
  assert.deepEqual(json.errors, ['ideas[2].kill is empty', 'ideas[2].basis has unknown findings: L09-F9'])
})

test('exits 1 with an empty stdout when the check cannot run', (t) => {
  const noLanes = fixture(t, {})
  const badLane = fixture(t, { lanes: ['../x'] })
  const noIdeas = fixture(t, { lanes: ['L01'] })
  for (const args of [[], ['nope', noLanes], ['reports', noLanes], ['reports', badLane], ['ideas', noIdeas]]) {
    const { status, json, stderr } = call(...args)
    assert.equal(status, 1)
    assert.equal(json, null)
    assert.match(stderr, /^ERROR: /)
  }
})
