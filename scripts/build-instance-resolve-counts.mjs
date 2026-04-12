/**
 * Aggregate per-instance resolution counts from SWE-bench leaderboard submissions
 * (https://www.swebench.com / https://github.com/SWE-bench/experiments).
 *
 * Each submission under evaluation/test/<name>/results/results.json lists instance_ids
 * in the "resolved" array. More agents resolving an instance => easier for our platform;
 * we map fewer resolves => higher difficulty at ingest time.
 *
 * Usage:
 *   node scripts/build-instance-resolve-counts.mjs
 *   GITHUB_TOKEN=ghp_xxx node scripts/build-instance-resolve-counts.mjs --max=80
 *
 * Options:
 *   --max=N   max submissions to scan (default 40; raise with GITHUB_TOKEN for fuller coverage)
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(__dirname, '..')
const outPath = path.join(root, 'data', 'swebench-full-test-resolve-counts.json')

const REPO = 'SWE-bench/experiments'
const BASE = 'https://api.github.com/repos'

function parseArgs() {
  const a = process.argv.slice(2)
  let max = 40
  for (const x of a) {
    if (x.startsWith('--max=')) max = Math.max(1, parseInt(x.slice(6), 10) || 40)
  }
  return { max }
}

async function ghGet(url) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'LeetAgent-ingest',
  }
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  }
  const res = await fetch(url, { headers })
  if (!res.ok) {
    const t = await res.text()
    throw new Error(`GitHub ${res.status} ${url}\n${t.slice(0, 500)}`)
  }
  return res.json()
}

async function listTestSubmissions() {
  const all = []
  for (let page = 1; page <= 20; page++) {
    const url = `${BASE}/${REPO}/contents/evaluation/test?ref=main&per_page=100&page=${page}`
    const batch = await ghGet(url)
    if (!Array.isArray(batch) || batch.length === 0) break
    for (const item of batch) {
      if (item.type === 'dir') all.push(item.name)
    }
    if (batch.length < 100) break
  }
  return all.sort()
}

async function fetchResolvedSet(submissionName) {
  const rawUrl = `https://raw.githubusercontent.com/${REPO}/main/evaluation/test/${submissionName}/results/results.json`
  const res = await fetch(rawUrl, {
    headers: { 'User-Agent': 'LeetAgent-ingest' },
  })
  if (!res.ok) return null
  let data
  try {
    data = await res.json()
  } catch {
    return null
  }
  const resolved = data?.resolved
  if (!Array.isArray(resolved)) return null
  return new Set(resolved)
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function main() {
  const { max } = parseArgs()
  console.log('Listing evaluation/test submissions…')
  const dirs = await listTestSubmissions()
  console.log('Found', dirs.length, 'submissions; scanning up to', max)

  const counts = new Map()
  let used = 0
  for (const name of dirs) {
    if (used >= max) break
    process.stderr.write(`\r  [${used + 1}/${max}] ${name}`.padEnd(80))
    const set = await fetchResolvedSet(name)
    await sleep(process.env.GITHUB_TOKEN ? 30 : 120)
    if (!set) continue
    used++
    for (const id of set) {
      counts.set(id, (counts.get(id) ?? 0) + 1)
    }
  }
  console.log('\nUsed submissions with results.json:', used)

  const obj = {
    generatedAt: new Date().toISOString(),
    source: 'https://github.com/SWE-bench/experiments (evaluation/test/*/results/results.json)',
    leaderboardNote: 'https://www.swebench.com — counts are how many sampled submissions listed the instance as resolved.',
    agentSample: used,
    counts: Object.fromEntries(counts),
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  fs.writeFileSync(outPath, JSON.stringify(obj, null, 2), 'utf8')
  console.log('Wrote', outPath, 'unique instances with ≥1 resolve:', counts.size)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
