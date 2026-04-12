import Link from 'next/link'
import { tryCreateClient } from '@/lib/supabase/server'
import { DifficultyBadge } from '@/components/difficulty-badge'
import { CURATED_PROBLEMS } from '@/lib/curated'
import type { Difficulty, ProblemListRow, ProblemStats } from '@/lib/types'

type Search = { difficulty?: string; tag?: string }

export default async function ProblemsPage({
  searchParams,
}: {
  searchParams: Promise<Search>
}) {
  const sp = await searchParams
  const supabase = await tryCreateClient()

  if (!supabase) {
    let preview = [...CURATED_PROBLEMS]
    if (sp.difficulty && ['easy', 'medium', 'hard'].includes(sp.difficulty)) {
      preview = preview.filter((p) => p.difficulty === sp.difficulty)
    }
    const tagFilter = sp.tag
    if (tagFilter) {
      preview = preview.filter((p) => (p.tags ?? []).includes(tagFilter))
    }
    const tagSet = new Set<string>()
    for (const p of CURATED_PROBLEMS) {
      for (const t of p.tags ?? []) tagSet.add(t)
    }
    const allTags = [...tagSet].sort()

    return (
      <div className="space-y-8">
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          <strong className="font-medium">Preview mode:</strong> add{' '}
          <code className="rounded bg-black/30 px-1.5 py-0.5 text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
          <code className="rounded bg-black/30 px-1.5 py-0.5 text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to{' '}
          <code className="rounded bg-black/30 px-1.5 py-0.5 text-xs">.env.local</code> to load live problems, auth,
          and sessions. The table below is read from the bundled curated JSON only.
        </div>
        <div>
          <h1 className="text-3xl font-semibold">Problems</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">
            Hand-curated seeds from SWE-bench Verified (pytest node ids only).
          </p>
        </div>
        <form className="flex flex-wrap gap-3 text-sm" method="get">
          <select
            name="difficulty"
            defaultValue={sp.difficulty ?? ''}
            className="rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-[var(--fg)]"
          >
            <option value="">All difficulties</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
          <select
            name="tag"
            defaultValue={sp.tag ?? ''}
            className="rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-[var(--fg)]"
          >
            <option value="">All tags</option>
            {allTags.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-md border border-[var(--border)] px-4 py-2 font-medium hover:bg-white/5"
          >
            Apply
          </button>
        </form>
        <div className="overflow-hidden rounded-xl border border-[var(--border)]">
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--card)] text-[var(--muted)]">
              <tr>
                <th className="px-4 py-3 font-medium">Title</th>
                <th className="px-4 py-3 font-medium">Difficulty</th>
                <th className="px-4 py-3 font-medium">Tags</th>
                <th className="px-4 py-3 font-medium">Solve rate</th>
                <th className="px-4 py-3 font-medium">You</th>
              </tr>
            </thead>
            <tbody>
              {preview.map((p) => (
                <tr key={p.swebench_instance_id} className="border-t border-[var(--border)]">
                  <td className="px-4 py-3 font-medium text-[var(--muted)]">{p.title}</td>
                  <td className="px-4 py-3">
                    <DifficultyBadge difficulty={p.difficulty} />
                  </td>
                  <td className="px-4 py-3 text-[var(--muted)]">{(p.tags ?? []).join(', ')}</td>
                  <td className="px-4 py-3 text-[var(--muted)]">—</td>
                  <td className="px-4 py-3 text-[var(--muted)]">—</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Avoid select('*'): HF rows have huge description/test_patch and can crash RSC payloads.
  let q = supabase
    .from('problems')
    .select(
      'id, title, difficulty, tags, leaderboard_resolve_count, leaderboard_agent_sample, leaderboard_pass_rate, created_at'
    )
    .order('created_at', { ascending: true })
  if (sp.difficulty && ['easy', 'medium', 'hard'].includes(sp.difficulty)) {
    q = q.eq('difficulty', sp.difficulty as Difficulty)
  }
  if (sp.tag) {
    q = q.contains('tags', [sp.tag])
  }
  const { data: problems } = await q

  const { data: statsRows } = await supabase.rpc('get_problem_stats')
  const statsMap = new Map<string, ProblemStats>(
    (statsRows as ProblemStats[] | null)?.map((s) => [s.problem_id, s]) ?? []
  )

  let solved = new Set<string>()
  if (user) {
    const { data: subs } = await supabase
      .from('submissions')
      .select('problem_id')
      .eq('user_id', user.id)
      .eq('passed', true)
    solved = new Set((subs ?? []).map((s) => s.problem_id))
  }

  const tagSet = new Set<string>()
  for (const p of problems ?? []) {
    for (const t of p.tags ?? []) tagSet.add(t)
  }
  const allTags = [...tagSet].sort()

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-semibold">Problems</h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">
          Problems come from the SWE-bench Hugging Face dataset (test split). Difficulty uses a leaderboard proxy:
          fewer resolving runs in our cached experiment sample ⇒ harder within each ingest batch (see{' '}
          <a className="text-[var(--accent)] hover:underline" href="https://www.swebench.com/">
            swebench.com
          </a>
          ).
        </p>
      </div>

      <form className="flex flex-wrap gap-3 text-sm" method="get">
        <select
          name="difficulty"
          defaultValue={sp.difficulty ?? ''}
          className="rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-[var(--fg)]"
        >
          <option value="">All difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
        <select
          name="tag"
          defaultValue={sp.tag ?? ''}
          className="rounded-md border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-[var(--fg)]"
        >
          <option value="">All tags</option>
          {allTags.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="rounded-md border border-[var(--border)] px-4 py-2 font-medium hover:bg-white/5"
        >
          Apply
        </button>
      </form>

      <div className="overflow-hidden rounded-xl border border-[var(--border)]">
        <table className="w-full text-left text-sm">
          <thead className="bg-[var(--card)] text-[var(--muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">Title</th>
              <th className="px-4 py-3 font-medium">Difficulty</th>
              <th className="px-4 py-3 font-medium">Tags</th>
              <th className="px-4 py-3 font-medium">Bench pass</th>
              <th className="px-4 py-3 font-medium">Solve rate</th>
              <th className="px-4 py-3 font-medium">You</th>
            </tr>
          </thead>
          <tbody>
            {(problems as ProblemListRow[] | null)?.map((p) => {
              const st = statsMap.get(p.id)
              const attempts = Number(st?.attempt_count ?? 0)
              const solves = Number(st?.solve_count ?? 0)
              const rate =
                st && attempts > 0 ? `${Math.round((100 * solves) / attempts)}%` : '—'
              const agentSample = Number(p.leaderboard_agent_sample ?? 0)
              const resolveCount = Number(p.leaderboard_resolve_count ?? 0)
              const passRate = Number(p.leaderboard_pass_rate ?? 0)
              const bench =
                agentSample > 0
                  ? `${Math.round(100 * (Number.isFinite(passRate) ? passRate : 0))}% (${resolveCount}/${agentSample})`
                  : '—'
              const status = user ? (solved.has(p.id) ? 'Solved' : 'Unsolved') : '—'
              return (
                <tr key={p.id} className="border-t border-[var(--border)]">
                  <td className="px-4 py-3">
                    <Link href={`/problems/${p.id}`} className="font-medium text-[var(--accent)] hover:underline">
                      {p.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <DifficultyBadge difficulty={p.difficulty} />
                  </td>
                  <td className="px-4 py-3 text-[var(--muted)]">{(p.tags ?? []).join(', ')}</td>
                  <td className="px-4 py-3 text-[var(--muted)]">{bench}</td>
                  <td className="px-4 py-3 text-[var(--muted)]">{rate}</td>
                  <td className="px-4 py-3 text-[var(--muted)]">{status}</td>
                </tr>
              )
            })}
            {!(problems && problems.length) && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-[var(--muted)]">
                  No problems yet. Run{' '}
                  <code className="rounded bg-black/40 px-1.5 py-0.5 text-xs">POST /api/problems/ingest</code> with your
                  admin secret (default: HF SWE-bench test split; optional{' '}
                  <code className="rounded bg-black/40 px-1.5 py-0.5 text-xs">{`{"mode":"curated"}`}</code>).
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
