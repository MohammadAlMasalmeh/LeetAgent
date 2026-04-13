import { redirect } from 'next/navigation'
import Link from 'next/link'
import { tryCreateClient } from '@/lib/supabase/server'
import { DifficultyBadge } from '@/components/difficulty-badge'
import type { ProblemRow, SubmissionRow } from '@/lib/types'

export default async function ProfilePage() {
  const supabase = await tryCreateClient()
  if (!supabase) {
    return (
      <div className="lc-panel mx-auto max-w-md space-y-4 p-8 text-center">
        <h1 className="text-[18px] font-semibold text-[var(--lc-text)]">Profile needs Supabase</h1>
        <p className="text-[13px] leading-relaxed text-[var(--lc-text-muted)]">
          Configure <code className="text-[var(--lc-text)]">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
          <code className="text-[var(--lc-text)]">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{' '}
          <code className="text-[var(--lc-text)]">.env.local</code>, then refresh.
        </p>
        <Link href="/" className="inline-block text-[13px] text-[var(--lc-brand)] no-underline hover:underline">
          Home
        </Link>
      </div>
    )
  }
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: submissions } = await supabase
    .from('submissions')
    .select('*, problems(title, difficulty)')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(30)

  const { data: solvedRows } = await supabase
    .from('submissions')
    .select('problem_id, problems(difficulty)')
    .eq('user_id', user.id)
    .eq('passed', true)

  const solvedProblems = new Set((solvedRows ?? []).map((r) => r.problem_id))
  const byDiff: Record<string, number> = {}
  for (const row of solvedRows ?? []) {
    const d = (row.problems as { difficulty?: string } | null)?.difficulty ?? 'unknown'
    byDiff[d] = (byDiff[d] ?? 0) + 1
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight text-[var(--lc-text)]">Profile</h1>
        <p className="mt-2 text-[13px] text-[var(--lc-text-muted)]">{user.email ?? user.id}</p>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="lc-panel p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--lc-text-muted)]">Solved</p>
          <p className="mt-1 font-mono text-[28px] font-semibold text-[var(--lc-text)]">{solvedProblems.size}</p>
        </div>
        <div className="lc-panel p-4 sm:col-span-2">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--lc-text-muted)]">
            By difficulty
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--lc-text-secondary)]">
            {Object.keys(byDiff).length === 0
              ? 'No passing submissions yet.'
              : Object.entries(byDiff)
                  .map(([d, n]) => `${d}: ${n} pass${n === 1 ? '' : 'es'}`)
                  .join(' · ')}
          </p>
        </div>
      </section>

      <section>
        <h2 className="text-[18px] font-semibold text-[var(--lc-text)]">Submissions</h2>
        <div className="lc-table-wrap mt-4">
          <table className="lc-table">
            <thead>
              <tr>
                <th>Problem</th>
                <th>Difficulty</th>
                <th>Result</th>
                <th>Tests</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {(submissions as (SubmissionRow & { problems: Pick<ProblemRow, 'title' | 'difficulty'> })[] | null)?.map(
                (s) => (
                  <tr key={s.id}>
                    <td>
                      <Link
                        href={`/problems/${s.problem_id}/results?submission=${s.id}`}
                        className="lc-prose-link"
                      >
                        {s.problems?.title ?? s.problem_id}
                      </Link>
                    </td>
                    <td>
                      {s.problems?.difficulty ? <DifficultyBadge difficulty={s.problems.difficulty} /> : '—'}
                    </td>
                    <td>
                      <span className={s.passed ? 'text-[var(--lc-success)]' : 'text-[var(--lc-danger)]'}>
                        {s.passed ? 'Accepted' : 'Wrong Answer'}
                      </span>
                    </td>
                    <td className="font-mono text-[12px] text-[var(--lc-text-muted)]">
                      {s.tests_passed}/{s.tests_total}
                    </td>
                    <td className="text-[12px] text-[var(--lc-text-muted)]">
                      {new Date(s.created_at).toLocaleString()}
                    </td>
                  </tr>
                )
              )}
              {!(submissions && submissions.length) && (
                <tr>
                  <td colSpan={5} className="!py-8 text-center text-[13px] text-[var(--lc-text-muted)]">
                    No submissions yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
