import Link from 'next/link'
import { tryCreateClient } from '@/lib/supabase/server'
import { DifficultyBadge } from '@/components/difficulty-badge'
import { CURATED_PROBLEMS } from '@/lib/curated'
import type { Difficulty, ProblemListRow, ProblemStats } from '@/lib/types'

type Search = { difficulty?: string; tag?: string }

function TagList({ tags }: { tags: string[] }) {
  if (!tags.length) return <span className="text-[var(--lc-text-muted)]">—</span>
  return (
    <span className="flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <span
          key={t}
          className="inline-block rounded border border-[var(--lc-border-subtle)] bg-[var(--lc-code-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--lc-text-secondary)]"
        >
          {t}
        </span>
      ))}
    </span>
  )
}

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
      <div className="space-y-6">
        <div className="border border-[var(--lc-border)] bg-[var(--lc-surface)] px-4 py-3 text-[13px] text-[var(--lc-text-secondary)]">
          <span className="font-medium text-[var(--lc-text)]">Preview mode.</span> Add{' '}
          <code className="rounded bg-[var(--lc-code-bg)] px-1.5 py-0.5 text-[11px] text-[var(--lc-brand)]">
            NEXT_PUBLIC_SUPABASE_URL
          </code>{' '}
          and{' '}
          <code className="rounded bg-[var(--lc-code-bg)] px-1.5 py-0.5 text-[11px] text-[var(--lc-brand)]">
            NEXT_PUBLIC_SUPABASE_ANON_KEY
          </code>{' '}
          to <code className="text-[11px] text-[var(--lc-text)]">.env.local</code> to load live problems, auth,
          and sessions. The table below is read from the bundled curated JSON only.
        </div>
        <div>
          <h1 className="text-[26px] font-semibold tracking-tight text-[var(--lc-text)]">Problems</h1>
          <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[var(--lc-text-muted)]">
            Hand-curated seeds from SWE-bench Verified (pytest node ids only).
          </p>
        </div>
        <form className="flex flex-wrap items-center gap-2 text-[13px]" method="get">
          <select
            name="difficulty"
            defaultValue={sp.difficulty ?? ''}
            className="h-9 rounded border border-[var(--lc-border)] bg-[var(--lc-surface)] px-3 text-[13px] text-[var(--lc-text)]"
          >
            <option value="">All difficulties</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
          <select
            name="tag"
            defaultValue={sp.tag ?? ''}
            className="h-9 rounded border border-[var(--lc-border)] bg-[var(--lc-surface)] px-3 text-[13px] text-[var(--lc-text)]"
          >
            <option value="">All tags</option>
            {allTags.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <button type="submit" className="lc-btn-secondary !h-9 !px-4 !py-0 !text-[13px]">
            Filter
          </button>
        </form>
        <div className="lc-table-wrap">
          <table className="lc-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Difficulty</th>
                <th>Tags</th>
                <th>Solve rate</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {preview.map((p) => (
                <tr key={p.swebench_instance_id}>
                  <td className="font-medium text-[var(--lc-text)]">{p.title}</td>
                  <td>
                    <DifficultyBadge difficulty={p.difficulty} />
                  </td>
                  <td>
                    <TagList tags={p.tags ?? []} />
                  </td>
                  <td className="text-[var(--lc-text-muted)]">—</td>
                  <td className="text-[var(--lc-text-muted)]">—</td>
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
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight text-[var(--lc-text)]">Problems</h1>
        <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[var(--lc-text-muted)]">
          Problems come from the SWE-bench Hugging Face dataset (test split). Difficulty uses a leaderboard proxy:
          fewer resolving runs in our cached experiment sample ⇒ harder within each ingest batch (see{' '}
          <a
            className="text-[var(--lc-brand)] no-underline hover:underline"
            href="https://www.swebench.com/"
            target="_blank"
            rel="noreferrer"
          >
            swebench.com
          </a>
          ).
        </p>
      </div>

      <form className="flex flex-wrap items-center gap-2 text-[13px]" method="get">
        <select
          name="difficulty"
          defaultValue={sp.difficulty ?? ''}
          className="h-9 rounded border border-[var(--lc-border)] bg-[var(--lc-surface)] px-3 text-[13px] text-[var(--lc-text)]"
        >
          <option value="">All difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
        <select
          name="tag"
          defaultValue={sp.tag ?? ''}
          className="h-9 rounded border border-[var(--lc-border)] bg-[var(--lc-surface)] px-3 text-[13px] text-[var(--lc-text)]"
        >
          <option value="">All tags</option>
          {allTags.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <button type="submit" className="lc-btn-secondary !h-9 !px-4 !py-0 !text-[13px]">
          Filter
        </button>
      </form>

      <div className="lc-table-wrap">
        <table className="lc-table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Difficulty</th>
              <th>Tags</th>
              <th>Bench pass</th>
              <th>Solve rate</th>
              <th>Status</th>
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
              const isSolved = user && solved.has(p.id)
              const statusLabel = user ? (isSolved ? 'Solved' : 'Todo') : '—'
              return (
                <tr key={p.id}>
                  <td>
                    <Link href={`/problems/${p.id}`} className="lc-prose-link">
                      {p.title}
                    </Link>
                  </td>
                  <td>
                    <DifficultyBadge difficulty={p.difficulty} />
                  </td>
                  <td>
                    <TagList tags={(p.tags as string[] | null) ?? []} />
                  </td>
                  <td className="font-mono text-[12px] text-[var(--lc-text-muted)]">{bench}</td>
                  <td className="font-mono text-[12px] text-[var(--lc-text-muted)]">{rate}</td>
                  <td>
                    {user ? (
                      <span
                        className={
                          isSolved ? 'text-[var(--lc-success)]' : 'text-[var(--lc-text-muted)]'
                        }
                      >
                        {statusLabel}
                      </span>
                    ) : (
                      <span className="text-[var(--lc-text-muted)]">—</span>
                    )}
                  </td>
                </tr>
              )
            })}
            {!(problems && problems.length) && (
              <tr>
                <td colSpan={6} className="!py-10 text-center text-[13px] text-[var(--lc-text-muted)]">
                  <p className="mx-auto max-w-lg leading-relaxed">
                    The database has no rows in <code className="text-[var(--lc-text)]">problems</code> yet. Load them
                    by sending a one-shot request to{' '}
                    <code className="rounded bg-[var(--lc-code-bg)] px-1.5 py-0.5 text-[11px] text-[var(--lc-brand)]">
                      POST /api/problems/ingest
                    </code>{' '}
                    (pulls the Hugging Face SWE-bench test split by default; add{' '}
                    <code className="rounded bg-[var(--lc-code-bg)] px-1.5 py-0.5 text-[11px]">
                      {`{"mode":"curated"}`}
                    </code>{' '}
                    for the small bundled set). With <code className="text-[var(--lc-text)]">next dev</code>, you can
                    leave <code className="text-[var(--lc-text)]">ADMIN_INGEST_SECRET</code> unset; in production set it
                    and send header <code className="text-[var(--lc-text)]">x-admin-secret</code>.
                  </p>
                  <pre className="lc-code-block mx-auto mt-4 max-w-xl overflow-x-auto p-4 text-left">
                    {[
                      'curl -X POST http://localhost:3000/api/problems/ingest \\',
                      '  -H "Content-Type: application/json" \\',
                      `  -d '${JSON.stringify({ limit: 50 })}'`,
                      '',
                      '# Omit "limit" to load the full HF test split (~2294). Adjust host/port if needed.',
                    ].join('\n')}
                  </pre>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
