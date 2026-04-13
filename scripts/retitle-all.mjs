/**
 * Generates fun titles for all SWE-bench problems in Supabase.
 * Uses Claude Haiku in batches of 20.
 *
 * Usage:
 *   node scripts/retitle-all.mjs
 *
 * Reads SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY from .env.local
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import Anthropic from '@anthropic-ai/sdk'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(__dirname, '..')

// Load .env.local
const envPath = path.join(root, '.env.local')
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim()
  }
}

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

const SYSTEM_PROMPT = `You generate fun, punchy challenge names for software debugging problems — like LeetCode titles.
Given a GitHub repo and bug description, produce a 3-7 word title that:
- Hints at what is broken without giving away the fix
- Sounds like a puzzle or mission name
- Is catchy and memorable
- May use the repo/library name when it adds flavor

Good examples:
- "The Vanishing Admin Lookup Key"
- "pytest's Stubborn Conftest Scope"
- "Django's Phantom Migration Path"
- "The ORM That Forgot to Count"
- "Flask's Rogue Cookie Jar"
- "sympy's Infinite Simplification Loop"

Reply ONLY with a JSON array of title strings in the same order as the inputs. No explanation, no markdown fences.`

const RAW_TITLE_RE = /^\w+__[\w.-]+-\d+$/
const TITLE_BATCH = 20
const PAGE = 500

function fallback(instanceId) {
  const parts = instanceId.split('__')
  const pkg = parts[0]?.replace(/_/g, '-') ?? ''
  const num = instanceId.match(/-(\d+)$/)?.[1] ?? ''
  const name = pkg.charAt(0).toUpperCase() + pkg.slice(1)
  return num ? `${name} Issue #${num}` : instanceId
}

async function generateTitles(items) {
  const numbered = items
    .map(
      (p, i) =>
        `${i + 1}. repo: ${p.repo_name}\n   problem: ${(p.description ?? '').slice(0, 350).replace(/\n+/g, ' ')}`
    )
    .join('\n\n')

  try {
    const msg = await ai.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: numbered }],
    })
    const text = msg.content[0]?.type === 'text' ? msg.content[0].text.trim() : ''
    const cleaned = text.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '').trim()
    const parsed = JSON.parse(cleaned)
    if (Array.isArray(parsed) && parsed.length === items.length) {
      return parsed.map((t, i) =>
        typeof t === 'string' && t.trim() ? t.trim() : fallback(items[i].swebench_instance_id ?? items[i].title)
      )
    }
  } catch (e) {
    console.error('  Claude error:', e.message)
  }
  return items.map((p) => fallback(p.swebench_instance_id ?? p.title))
}

async function main() {
  console.log('Fetching problems that need retitling...')

  let offset = 0
  let totalUpdated = 0
  let totalScanned = 0

  while (true) {
    const { data: page, error } = await db
      .from('problems')
      .select('id, title, swebench_instance_id, repo_name, description')
      .order('created_at', { ascending: true })
      .range(offset, offset + PAGE - 1)

    if (error) { console.error('Supabase error:', error.message); break }
    if (!page || page.length === 0) break

    totalScanned += page.length
    const needsWork = page.filter(
      (p) => p.swebench_instance_id && RAW_TITLE_RE.test(p.title)
    )

    console.log(`Page ${offset}–${offset + page.length - 1}: ${needsWork.length}/${page.length} need titles`)

    for (let i = 0; i < needsWork.length; i += TITLE_BATCH) {
      const slice = needsWork.slice(i, i + TITLE_BATCH)
      process.stderr.write(`\r  Titling ${totalUpdated + i + 1}–${totalUpdated + i + slice.length}…`.padEnd(60))
      const titles = await generateTitles(slice)

      for (let j = 0; j < slice.length; j++) {
        const { error: upErr } = await db
          .from('problems')
          .update({ title: titles[j] })
          .eq('id', slice[j].id)
        if (upErr) console.error(`\n  Update error for ${slice[j].id}:`, upErr.message)
      }
      totalUpdated += slice.length
    }

    if (page.length < PAGE) break
    offset += PAGE
  }

  console.log(`\n\nDone. Scanned ${totalScanned} problems, updated ${totalUpdated} titles.`)
}

main().catch((e) => { console.error(e); process.exit(1) })
