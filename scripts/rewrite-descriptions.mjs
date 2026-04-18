/**
 * Rewrites raw GitHub-issue descriptions into clean, focused problem statements.
 * Uses Claude Haiku. One problem per request.
 *
 * Usage:
 *   node scripts/rewrite-descriptions.mjs           # skips already-clean rows
 *   node scripts/rewrite-descriptions.mjs --force   # rewrites every row
 *   node scripts/rewrite-descriptions.mjs --limit=10
 *   node scripts/rewrite-descriptions.mjs --dry-run
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY from .env.local
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import Anthropic from '@anthropic-ai/sdk'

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
const DRY_RUN = args.includes('--dry-run')
const LIMIT = Number(args.find((a) => a.startsWith('--limit='))?.slice('--limit='.length)) || Infinity

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local')
  process.exit(1)
}
if (!ANTHROPIC_KEY) {
  console.error('Missing ANTHROPIC_API_KEY in .env.local')
  process.exit(1)
}

const db = createClient(SUPABASE_URL, SERVICE_KEY)
const ai = new Anthropic({ apiKey: ANTHROPIC_KEY })

const SYSTEM_PROMPT = `You rewrite raw GitHub bug reports into clean, focused problem statements for an agentic-coding practice platform (like LeetCode, but for real-world bugs).

Input: a repo name + a raw GitHub issue body (may contain HTML comments, contributing-guideline boilerplate, screenshots, markdown noise).

Output: a clean markdown problem statement with this exact structure:
## Problem
One or two sentences stating what is broken, in plain language.

## Reproduce
The minimal code snippet, command, or steps that trigger the bug. Preserve original code fences. Skip this section if the issue has no reproduction.

## Expected
One or two sentences describing what should happen instead.

## Actual
The error message, wrong output, or wrong behavior. Preserve tracebacks verbatim in a code fence, but trim boilerplate frames.

Rules:
- Strip all HTML comments (<!-- ... -->).
- Strip contributing-guideline boilerplate ("Please check our contributing guidelines", CODE_OF_CONDUCT links, "Please have a search on our GitHub repository", "pip install git+..." install instructions).
- Strip image/screenshot links (![...](...)).
- Do not add fixes, hints, or your own commentary.
- Do not reveal which file or function to edit.
- Keep it under ~250 words unless a traceback is essential.
- Output ONLY the markdown. No preamble, no fences around the whole thing, no explanation.`

function needsRewrite(desc) {
  if (!desc) return false
  if (FORCE) return true
  return (
    /<!--/.test(desc) ||
    /Please (be sure to )?check(?: out)? (?:our )?contributing/i.test(desc) ||
    /CODE_OF_CONDUCT/.test(desc) ||
    /pip install git\+https:\/\/github\.com/.test(desc) ||
    /!\[[^\]]*\]\(https?:\/\//.test(desc)
  )
}

async function rewriteOne(row) {
  const input = `Repo: ${row.repo_name}\n\n--- Raw issue body ---\n${row.description}`
  const msg = await ai.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 1500,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: input }],
  })
  const text = msg.content[0]?.type === 'text' ? msg.content[0].text.trim() : ''
  if (!text) throw new Error('empty response')
  return text
}

async function main() {
  console.log(`Mode: ${DRY_RUN ? 'DRY RUN' : 'WRITE'}${FORCE ? ' (force)' : ''} limit=${LIMIT === Infinity ? 'none' : LIMIT}`)

  const PAGE = 500
  let offset = 0
  let updated = 0
  let skipped = 0
  let failed = 0

  outer: while (true) {
    const { data: page, error } = await db
      .from('problems')
      .select('id, title, repo_name, description')
      .order('created_at', { ascending: true })
      .range(offset, offset + PAGE - 1)

    if (error) { console.error('Supabase error:', error.message); break }
    if (!page || page.length === 0) break

    for (const row of page) {
      if (updated + failed >= LIMIT) break outer
      if (!needsRewrite(row.description)) { skipped++; continue }

      process.stderr.write(`\r[${updated + 1}] ${row.title?.slice(0, 60) ?? row.id}`.padEnd(80))

      try {
        const cleaned = await rewriteOne(row)
        if (DRY_RUN) {
          console.log(`\n--- ${row.title} (${row.id}) ---\n${cleaned}\n`)
        } else {
          const { error: upErr } = await db
            .from('problems')
            .update({ description: cleaned })
            .eq('id', row.id)
          if (upErr) { failed++; console.error(`\n  update error: ${upErr.message}`); continue }
        }
        updated++
      } catch (e) {
        failed++
        console.error(`\n  ${row.id}: ${e.message}`)
      }
    }

    if (page.length < PAGE) break
    offset += PAGE
  }

  console.log(`\n\nDone. updated=${updated} skipped=${skipped} failed=${failed}`)
}

main().catch((e) => { console.error(e); process.exit(1) })
