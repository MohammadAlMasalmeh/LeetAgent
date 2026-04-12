import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { CURATED_PROBLEMS } from '@/lib/curated'

export async function POST(request: Request) {
  const secret = process.env.ADMIN_INGEST_SECRET
  if (!secret || request.headers.get('x-admin-secret') !== secret) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const admin = createAdminClient()
  const rows = CURATED_PROBLEMS.map((p) => ({
    title: p.title,
    difficulty: p.difficulty,
    description: p.description,
    repo_name: p.repo_name,
    base_commit: p.base_commit,
    test_patch: p.test_patch,
    test_patch_diff: p.test_patch_diff,
    hints: p.hints,
    tags: p.tags,
    source: p.source,
    source_notes: p.source_notes,
    verified: p.verified,
    swebench_instance_id: p.swebench_instance_id,
  }))

  const { data, error } = await admin
    .from('problems')
    .upsert(rows, { onConflict: 'swebench_instance_id' })
    .select('id')

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ insertedOrUpdated: data?.length ?? 0 })
}
