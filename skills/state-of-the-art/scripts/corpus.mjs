#!/usr/bin/env node
// Node 20+. Zero-dependency, read-only checks for a state-of-the-art run directory.
// Usage: corpus.mjs reports <run-dir> | corpus.mjs ideas <run-dir>
// Prints JSON on stdout. Exit 0 = the check ran (read `ok`), exit 1 = it could not run.

import fs from 'node:fs'
import path from 'node:path'

const KINDS = ['paper', 'code', 'docs', 'blog', 'forum', 'talk', 'patent', 'dataset', 'other']
const MAX_FINDINGS = 12
const IDEA_FIELDS = ['title', 'hypothesis', 'experiment', 'metric', 'baseline', 'kill']

const text = (x) => typeof x === 'string' && x.trim().length > 0
const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)

function readJson(file) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false })
  if (!stat) return { missing: true }
  if (!stat.isFile()) return { error: 'not a regular file' }
  try {
    return { value: JSON.parse(fs.readFileSync(file, 'utf8')) }
  } catch (e) {
    return { error: `invalid JSON: ${e.message}` }
  }
}

// One key per source, so the same page found by two lanes counts once.
function urlKey(raw) {
  let url
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  for (const name of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid$|gclid$)/i.test(name)) url.searchParams.delete(name)
  }
  const host = url.hostname.replace(/^www\./, '')
  let pathname = url.pathname.replace(/\/+$/, '')
  if (host === 'arxiv.org') {
    pathname = pathname.replace(/^\/(pdf|html)\//, '/abs/').replace(/\.pdf$/, '').replace(/v\d+$/, '')
  }
  return host + pathname + url.search
}

function readLanes(run) {
  const { value, missing, error } = readJson(path.join(run, 'lanes.json'))
  if (missing) throw new Error('lanes.json not found in the run directory')
  if (error) throw new Error(`lanes.json: ${error}`)
  if (!Array.isArray(value) || value.length === 0) throw new Error('lanes.json must be a non-empty array')
  const ids = new Set()
  for (const lane of value) {
    if (!isObject(lane) || !/^L\d{2,3}$/.test(lane.id)) throw new Error('every lane needs an id such as "L01"')
    if (ids.has(lane.id)) throw new Error(`duplicate lane id: ${lane.id}`)
    ids.add(lane.id)
  }
  return [...ids]
}

function checkReport(lane, report) {
  if (!isObject(report)) return ['report must be a JSON object']
  const errors = []
  if (report.lane !== lane) errors.push(`lane must be "${lane}"`)
  for (const key of ['findings', 'leads', 'deadEnds']) {
    if (!Array.isArray(report[key])) errors.push(`${key} must be an array`)
  }
  if (errors.length > 0) return errors
  if (report.findings.length > MAX_FINDINGS) errors.push(`more than ${MAX_FINDINGS} findings`)
  if (report.findings.length === 0 && report.deadEnds.length === 0) {
    errors.push('no findings and no deadEnds')
  }
  const seen = new Set()
  report.findings.forEach((f, i) => {
    const at = `findings[${i}]`
    if (!isObject(f)) return errors.push(`${at} must be an object`)
    if (typeof f.id !== 'string' || !new RegExp(`^${lane}-F\\d+$`).test(f.id)) {
      errors.push(`${at}.id must look like "${lane}-F1"`)
    } else if (seen.has(f.id)) {
      errors.push(`${at}.id is duplicated: ${f.id}`)
    }
    seen.add(f.id)
    if (!text(f.claim)) errors.push(`${at}.claim is empty`)
    if (!text(f.quote)) errors.push(`${at}.quote is empty`)
    if (!text(f.url) || urlKey(f.url) === null) errors.push(`${at}.url is not an http(s) URL`)
    if (!KINDS.includes(f.kind)) errors.push(`${at}.kind must be one of ${KINDS.join(', ')}`)
  })
  report.leads.forEach((l, i) => {
    if (!isObject(l) || !text(l.lead)) errors.push(`leads[${i}].lead is empty`)
  })
  return errors
}

function reports(run) {
  const lanes = readLanes(run)
  const missing = []
  const invalid = []
  const empty = []
  const leads = []
  const kinds = {}
  const lanesByUrl = new Map()
  const findings = new Map()

  for (const lane of lanes) {
    const read = readJson(path.join(run, 'reports', `${lane}.json`))
    if (read.missing) {
      missing.push(lane)
      continue
    }
    const errors = read.error ? [read.error] : checkReport(lane, read.value)
    if (errors.length > 0) {
      invalid.push({ lane, errors })
      continue
    }
    if (read.value.findings.length === 0) empty.push(lane)
    for (const f of read.value.findings) {
      const key = urlKey(f.url)
      findings.set(f.id, key)
      kinds[f.kind] = (kinds[f.kind] ?? 0) + 1
      if (!lanesByUrl.has(key)) lanesByUrl.set(key, new Set())
      lanesByUrl.get(key).add(lane)
    }
    for (const l of read.value.leads) leads.push({ lane, lead: l.lead, why: l.why ?? '' })
  }

  const result = {
    ok: missing.length === 0 && invalid.length === 0,
    lanes: lanes.length,
    usable: lanes.length - missing.length - invalid.length,
    missing,
    invalid,
    empty,
    findings: findings.size,
    uniqueUrls: lanesByUrl.size,
    kinds,
    sharedUrls: [...lanesByUrl]
      .filter(([, set]) => set.size > 1)
      .map(([url, set]) => ({ url, lanes: [...set] })),
    leads
  }
  return { result, findings }
}

function ideas(run) {
  const { findings } = reports(run)
  const { value, missing, error } = readJson(path.join(run, 'ideas.json'))
  if (missing) throw new Error('ideas.json not found in the run directory')
  if (error) throw new Error(`ideas.json: ${error}`)
  if (!Array.isArray(value) || value.length === 0) throw new Error('ideas.json must be a non-empty array')

  const errors = []
  const singleSource = []
  const seen = new Set()
  value.forEach((idea, i) => {
    const at = `ideas[${i}]`
    if (!isObject(idea)) return errors.push(`${at} must be an object`)
    if (typeof idea.id !== 'string' || !/^P\d+$/.test(idea.id)) errors.push(`${at}.id must look like "P1"`)
    else if (seen.has(idea.id)) errors.push(`${at}.id is duplicated: ${idea.id}`)
    seen.add(idea.id)
    for (const key of IDEA_FIELDS) if (!text(idea[key])) errors.push(`${at}.${key} is empty`)
    if (!Array.isArray(idea.basis) || idea.basis.length === 0) {
      return errors.push(`${at}.basis must list finding ids`)
    }
    const unknown = idea.basis.filter((id) => !findings.has(id))
    if (unknown.length > 0) errors.push(`${at}.basis has unknown findings: ${unknown.join(', ')}`)
    const sources = new Set(idea.basis.filter((id) => findings.has(id)).map((id) => findings.get(id)))
    if (sources.size === 1) singleSource.push(idea.id)
  })
  return { ok: errors.length === 0, ideas: value.length, errors, singleSource }
}

try {
  const [command, run, ...rest] = process.argv.slice(2)
  if (!['reports', 'ideas'].includes(command) || !run || rest.length > 0) {
    throw new Error('usage: corpus.mjs reports|ideas <run-dir>')
  }
  const output = command === 'reports' ? reports(run).result : ideas(run)
  process.stdout.write(JSON.stringify(output, null, 2) + '\n')
} catch (e) {
  process.stderr.write(`ERROR: ${e.message}\n`)
  process.exitCode = 1
}
