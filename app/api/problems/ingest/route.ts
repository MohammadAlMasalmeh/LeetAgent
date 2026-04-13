import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { CURATED_PROBLEMS } from '@/lib/curated'
import {
  fetchSweBenchTestPage,
  hintsFromRow,
  parseFailToPass,
  tagsFromRepo,
  type HfSweBenchRow,
} from '@/lib/swebench-hf'
import { assignDifficultyByBatchRanks, loadLeaderboardStats, passRateForInstance } from '@/lib/swebench-leaderboard'
import { generateFunTitles, type TitleInput } from '@/lib/title-generator'

const UPSERT_CHUNK = 100
/** HF `test` split size (SWE-bench Full test). */
const HF_TEST_SPLIT_SIZE = 2294

/**
 * Inline title generation threshold: if the batch is small enough, generate fun titles
 * during ingest. Larger ingests should call POST /api/problems/retitle separately.
 */
const INLINE_TITLE_THRESHOLD = 200
const TITLE_BATCH = 20

type IngestBody = {
  mode?: 'hf' | 'curated'
  /** Max rows to pull from HF test split (default full split). */
  limit?: number
  /** Row offset in HF test split. */
  offset?: number
  /**
   * Generate fun AI titles inline. Defaults to true when limit ≤ 200.
   * For large ingests leave this false and call POST /api/problems/retitle afterward.
   */
  generateTitles?: boolean
}

export async function POST(request: Request) {
  const secret = process.env.ADMIN_INGEST_SECRET?.trim()
  const provided = request.headers.get('x-admin-secret')
  if (secret) {
    if (provided !== secret) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
  } else if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json(
      { error: 'Set ADMIN_INGEST_SECRET in production before calling ingest.' },
      { status: 403 }
    )
  }

  let body: IngestBody = {}
  try {
    body = (await request.json()) as IngestBody
  } catch {
    body = {}
  }

  const mode = body.mode === 'curated' ? 'curated' : 'hf'
  const admin = createAdminClient()

  if (mode === 'curated') {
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
      leaderboard_resolve_count: 0,
      leaderboard_agent_sample: 0,
      leaderboard_pass_rate: 0,
    }))

    const { data, error } = await admin
      .from('problems')
      .upsert(rows, { onConflict: 'swebench_instance_id' })
      .select('id')

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ mode: 'curated', insertedOrUpdated: data?.length ?? 0 })
  }

  const limit = Math.min(
    Math.max(1, Math.floor(body.limit ?? HF_TEST_SPLIT_SIZE)),
    HF_TEST_SPLIT_SIZE
  )
  const startOffset = Math.max(0, Math.floor(body.offset ?? 0))

  const stats = loadLeaderboardStats()
  const agentSampleNote = stats?.agentSample ?? 0

  const collected: HfSweBenchRow[] = []
  let hfOffset = startOffset
  while (collected.length < limit) {
    const pageSize = Math.min(UPSERT_CHUNK, limit - collected.length)
    const batch = await fetchSweBenchTestPage(hfOffset, pageSize)
    if (batch.length === 0) break
    collected.push(...batch)
    hfOffset += batch.length
    if (batch.length < pageSize) break
  }

  type Candidate = {
    row: HfSweBenchRow
    passRate: number
    resolveCount: number
    agentSample: number
  }
  const candidates: Candidate[] = []
  let skippedNoPatch = 0
  let skippedNoTests = 0

  for (const row of collected) {
    const testPat = row.test_patch?.trim()
    if (!testPat) {
      skippedNoPatch++
      continue
    }
    const ftp = parseFailToPass(row.FAIL_TO_PASS)
    if (ftp.length === 0) {
      skippedNoTests++
      continue
    }
    const pr = passRateForInstance(stats, row.instance_id)
    candidates.push({
      row,
      passRate: pr.passRate,
      resolveCount: pr.resolveCount,
      agentSample: pr.agentSample,
    })
  }

  const tiers = assignDifficultyByBatchRanks(candidates.map((c) => c.passRate))

  // Generate fun titles inline when the batch is small enough
  const wantInlineTitles =
    body.generateTitles !== undefined
      ? body.generateTitles
      : candidates.length <= INLINE_TITLE_THRESHOLD
  const funTitles: string[] = []
  if (wantInlineTitles && process.env.ANTHROPIC_API_KEY) {
    for (let i = 0; i < candidates.length; i += TITLE_BATCH) {
      const slice = candidates.slice(i, i + TITLE_BATCH)
      const inputs: TitleInput[] = slice.map((c) => ({
        instanceId: c.row.instance_id,
        repo: c.row.repo,
        problemStatement: c.row.problem_statement ?? '',
      }))
      const batch = await generateFunTitles(inputs)
      funTitles.push(...batch)
    }
  }

  const rows = candidates.map((c, i) => {
    const { row, resolveCount, agentSample } = c
    const prStored = agentSample > 0 ? resolveCount / agentSample : 0
    const title = funTitles[i] ?? row.instance_id
    return {
      title,
      difficulty: tiers[i]!,
      description: row.problem_statement?.trim() ?? '',
      repo_name: row.repo,
      base_commit: row.base_commit,
      test_patch: row.test_patch.trim(),
      test_patch_diff: null,
      hints: hintsFromRow(row.hints_text),
      tags: tagsFromRepo(row.repo),
      source: 'princeton-nlp/SWE-bench',
      source_notes: `Hugging Face datasets — test split. Leaderboard proxy: ${resolveCount}/${agentSample || '—'} submissions resolved this instance in our cached SWE-bench experiments sample (see README / swebench.com). Batch difficulty: lower resolve rate ⇒ harder within this ingest.`,
      verified: false,
      swebench_instance_id: row.instance_id,
      leaderboard_resolve_count: resolveCount,
      leaderboard_agent_sample: agentSample,
      leaderboard_pass_rate: prStored,
    }
  })

  let insertedOrUpdated = 0
  for (let i = 0; i < rows.length; i += UPSERT_CHUNK) {
    const slice = rows.slice(i, i + UPSERT_CHUNK)
    const { data, error } = await admin
      .from('problems')
      .upsert(slice, { onConflict: 'swebench_instance_id' })
      .select('id')
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }
    insertedOrUpdated += data?.length ?? 0
  }

  return NextResponse.json({
    mode: 'hf',
    insertedOrUpdated,
    hfRowsFetched: collected.length,
    problemsBuilt: rows.length,
    skippedNoPatch,
    skippedNoTests,
    leaderboardAgentSample: agentSampleNote,
    leaderboardStatsLoaded: Boolean(stats),
    titlesGenerated: funTitles.length,
    titlesNote:
      funTitles.length < rows.length
        ? 'Run POST /api/problems/retitle to generate fun titles for remaining problems.'
        : 'All titles generated.',
  })
}
