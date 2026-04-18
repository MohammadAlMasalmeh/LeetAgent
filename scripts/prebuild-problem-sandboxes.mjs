/**
 * Pre-builds one E2B snapshot per problem so end-users get instant sandboxes
 * on page open. Mirrors coldProvision() in lib/e2b/session.ts.
 *
 * Usage:
 *   node scripts/prebuild-problem-sandboxes.mjs               # all problems without a snapshot
 *   node scripts/prebuild-problem-sandboxes.mjs --force       # rebuild even if snapshot exists
 *   node scripts/prebuild-problem-sandboxes.mjs --limit=5
 *   node scripts/prebuild-problem-sandboxes.mjs --id=<problem_id>
 *   node scripts/prebuild-problem-sandboxes.mjs --concurrency=3
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, E2B_API_KEY,
 * E2B_SANDBOX_TEMPLATE (optional) from .env.local.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { Sandbox, CommandExitError } from 'e2b'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(__dirname, '..')

const envPath = path.join(root, '.env.local')
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim()
  }
}

const args = process.argv.slice(2)
const FORCE = args.includes('--force')
const LIMIT = Number(args.find((a) => a.startsWith('--limit='))?.slice('--limit='.length)) || Infinity
const CONCURRENCY = Math.max(1, Number(args.find((a) => a.startsWith('--concurrency='))?.slice('--concurrency='.length)) || 1)
const ONLY_ID = args.find((a) => a.startsWith('--id='))?.slice('--id='.length) || null

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const E2B_KEY = process.env.E2B_API_KEY
const TEMPLATE = process.env.E2B_SANDBOX_TEMPLATE?.trim() || 'base'

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local')
  process.exit(1)
}
if (!E2B_KEY) {
  console.error('Missing E2B_API_KEY in .env.local')
  process.exit(1)
}

const db = createClient(SUPABASE_URL, SERVICE_KEY)
const e2bOpts = { apiKey: E2B_KEY }
const REPO_DIR = '/home/user/repo'
// Prebuild can run much longer than a user session; give it 60 min before auto-kill.
const PROVISION_TIMEOUT_MS = 60 * 60 * 1000

async function runOrThrow(sbx, cmd, cwd, timeoutMs = 600_000) {
  try {
    return await sbx.commands.run(cmd, { cwd, timeoutMs })
  } catch (e) {
    if (e instanceof CommandExitError) {
      throw new Error(
        `Command failed (exit ${e.exitCode}): ${cmd}\n--- stderr ---\n${e.stderr?.slice(-4000) ?? ''}`
      )
    }
    throw e
  }
}

async function prebuildOne(problem) {
  const label = `${problem.repo_name}@${problem.base_commit.slice(0, 7)}`
  console.log(`[${problem.id}] ${label} — spawning sandbox`)

  const sbx = await Sandbox.create(TEMPLATE, { ...e2bOpts, timeoutMs: PROVISION_TIMEOUT_MS })
  const sandboxId = sbx.sandboxId

  try {
    const cloneUrl = `https://github.com/${problem.repo_name}.git`
    console.log(`[${problem.id}] cloning…`)
    await runOrThrow(sbx, `git clone ${cloneUrl} ${REPO_DIR}`, undefined, 600_000)
    await runOrThrow(sbx, `git checkout ${problem.base_commit}`, REPO_DIR, 120_000)
    console.log(`[${problem.id}] installing deps…`)
    const UV = '/home/user/.local/bin/uv'
    const VENV = '/home/user/venv'
    const PIP = `${UV} pip install --python ${VENV}/bin/python`
    await runOrThrow(sbx, 'curl -LsSf https://astral.sh/uv/install.sh | sh', undefined, 120_000)
    await runOrThrow(sbx, `${UV} python install 3.10`, undefined, 300_000)
    await runOrThrow(sbx, `${UV} venv ${VENV} --python 3.10`, REPO_DIR, 60_000)
    await runOrThrow(sbx, `${PIP} "setuptools<60" wheel Cython "numpy<2" extension_helpers configobj pyyaml`, REPO_DIR, 300_000)
    await runOrThrow(
      sbx,
      `${PIP} --no-build-isolation ".[test]" || ${PIP} --no-build-isolation ".[tests]" || ${PIP} --no-build-isolation .`,
      REPO_DIR,
      900_000
    )

    console.log(`[${problem.id}] creating snapshot…`)
    const { snapshotId } = await Sandbox.createSnapshot(sandboxId, e2bOpts)
    console.log(`[${problem.id}] snapshot=${snapshotId}`)

    const { error: upErr } = await db
      .from('problems')
      .update({ e2b_snapshot_id: snapshotId })
      .eq('id', problem.id)
    if (upErr) throw new Error(`DB update: ${upErr.message}`)

    return { ok: true, snapshotId }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  } finally {
    // createSnapshot may already have paused/stopped the sandbox, but kill is idempotent.
    await Sandbox.kill(sandboxId, e2bOpts).catch(() => {})
  }
}

async function runPool(items, worker, concurrency) {
  const results = []
  let next = 0
  async function lane() {
    while (next < items.length) {
      const i = next++
      results[i] = await worker(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => lane()))
  return results
}

async function main() {
  console.log(
    `Mode: ${FORCE ? 'FORCE (rebuild all)' : 'only missing'} concurrency=${CONCURRENCY} limit=${LIMIT === Infinity ? 'none' : LIMIT}`
  )

  let query = db.from('problems').select('id, repo_name, base_commit, e2b_snapshot_id').order('created_at', { ascending: true })
  if (ONLY_ID) query = query.eq('id', ONLY_ID)
  const { data, error } = await query
  if (error) { console.error('Supabase error:', error.message); process.exit(1) }

  const targets = (data ?? [])
    .filter((p) => FORCE || !p.e2b_snapshot_id)
    .slice(0, LIMIT === Infinity ? undefined : LIMIT)

  console.log(`${targets.length} problem(s) to build (skipping ${(data ?? []).length - targets.length})`)
  if (targets.length === 0) return

  let okCount = 0
  let failCount = 0
  const results = await runPool(targets, prebuildOne, CONCURRENCY)
  for (let i = 0; i < results.length; i++) {
    if (results[i].ok) okCount++
    else { failCount++; console.error(`[${targets[i].id}] FAILED: ${results[i].error}`) }
  }
  console.log(`\nDone. built=${okCount} failed=${failCount}`)
}

main().catch((e) => { console.error(e); process.exit(1) })
