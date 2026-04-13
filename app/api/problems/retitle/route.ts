/**
 * POST /api/problems/retitle
 *
 * Fetches problems whose title looks like a raw SWE-bench instance_id
 * (i.e. matches /\w+__\w+-\d+/) and replaces them with AI-generated fun names.
 *
 * Body: { offset?: number; limit?: number }
 * Response: { updated: number; nextOffset: number; done: boolean }
 *
 * Paginate by calling repeatedly until done === true.
 *
 * Example (local dev, no secret needed):
 *   curl -X POST http://localhost:3000/api/problems/retitle \
 *     -H "Content-Type: application/json" \
 *     -d '{"limit": 100}'
 */

import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { generateFunTitles, type TitleInput } from '@/lib/title-generator'

const TITLE_BATCH = 20

type RetitleBody = {
  offset?: number
  limit?: number
}

const RAW_TITLE_RE = /^\w+__[\w.-]+-\d+$/

export async function POST(request: Request) {
  const secret = process.env.ADMIN_INGEST_SECRET?.trim()
  const provided = request.headers.get('x-admin-secret')
  if (secret) {
    if (provided !== secret) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
  } else if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json(
      { error: 'Set ADMIN_INGEST_SECRET in production before calling retitle.' },
      { status: 403 }
    )
  }

  let body: RetitleBody = {}
  try {
    body = (await request.json()) as RetitleBody
  } catch {
    body = {}
  }

  const limit = Math.min(Math.max(1, Math.floor(body.limit ?? 100)), 500)
  const offset = Math.max(0, Math.floor(body.offset ?? 0))

  const admin = createAdminClient()

  // Fetch the page of problems
  const { data: problems, error } = await admin
    .from('problems')
    .select('id, title, swebench_instance_id, repo_name, description')
    .order('created_at', { ascending: true })
    .range(offset, offset + limit - 1)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (!problems || problems.length === 0) {
    return NextResponse.json({ updated: 0, nextOffset: offset, done: true })
  }

  // Only retitle problems that still have a raw instance_id as their title
  const needsRetitle = problems.filter(
    (p) => p.swebench_instance_id && RAW_TITLE_RE.test(p.title)
  )

  let updated = 0
  for (let i = 0; i < needsRetitle.length; i += TITLE_BATCH) {
    const slice = needsRetitle.slice(i, i + TITLE_BATCH)
    const inputs: TitleInput[] = slice.map((p) => ({
      instanceId: p.swebench_instance_id ?? p.title,
      repo: p.repo_name,
      problemStatement: p.description ?? '',
    }))

    const titles = await generateFunTitles(inputs)

    for (let j = 0; j < slice.length; j++) {
      const { error: upErr } = await admin
        .from('problems')
        .update({ title: titles[j]! })
        .eq('id', slice[j]!.id)

      if (!upErr) updated++
    }
  }

  const nextOffset = offset + problems.length
  const done = problems.length < limit

  return NextResponse.json({ updated, nextOffset, done, scanned: problems.length })
}
