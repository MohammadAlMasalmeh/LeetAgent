import { redirect } from 'next/navigation'
import Link from 'next/link'
import { tryCreateClient } from '@/lib/supabase/server'
import { DifficultyBadge } from '@/components/difficulty-badge'
import type { ProblemRow, SubmissionRow } from '@/lib/types'

export default async function ProfilePage() {
  const supabase = await tryCreateClient()
  if (!supabase) {
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-8 text-center">
        <h1 className="text-xl font-semibold">Profile needs Supabase</h1>
        <p className="text-sm text-[var(--muted)]">
          Configure <code className="text-[var(--fg)]">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
          <code className="text-[var(--fg)]">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{' '}
          <code className="text-[var(--fg)]">.env.local</code>, then refresh.
        </p>
        <Link href="/" className="inline-block text-sm text-[var(--accent)] hover:underline">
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
    <div className="space-y-10">
      <div>
        <h1 className="text-3xl font-semibold">Profile</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">Signed in as {user.email ?? user.id}</p>
      </div>

      <section className="grid gap-6 md:grid-cols-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <p className="text-xs uppercase text-[var(--muted)]">Problems solved</p>
          <p className="mt-2 text-3xl font-semibold">{solvedProblems.size}</p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 md:col-span-2">
          <p className="text-xs uppercase text-[var(--muted)]">Solve rate by difficulty</p>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {Object.keys(byDiff).length === 0
              ? 'No passing submissions yet.'
              : Object.entries(byDiff)
                  .map(([d, n]) => `${d}: ${n} pass${n === 1 ? '' : 'es'}`)
                  .join(' · ')}
          </p>
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold">Recent submissions</h2>
        <div className="mt-4 overflow-hidden rounded-xl border border-[var(--border)]">
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--card)] text-[var(--muted)]">
              <tr>
                <th className="px-4 py-3">Problem</th>
                <th className="px-4 py-3">Difficulty</th>
                <th className="px-4 py-3">Result</th>
                <th className="px-4 py-3">Tests</th>
                <th className="px-4 py-3">When</th>
              </tr>
            </thead>
            <tbody>
              {(submissions as (SubmissionRow & { problems: Pick<ProblemRow, 'title' | 'difficulty'> })[] | null)?.map(
                (s) => (
                  <tr key={s.id} className="border-t border-[var(--border)]">
                    <td className="px-4 py-3">
                      <Link
                        href={`/problems/${s.problem_id}/results?submission=${s.id}`}
                        className="text-[var(--accent)] hover:underline"
                      >
                        {s.problems?.title ?? s.problem_id}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {s.problems?.difficulty ? <DifficultyBadge difficulty={s.problems.difficulty} /> : '—'}
                    </td>
                    <td className="px-4 py-3">{s.passed ? 'Pass' : 'Fail'}</td>
                    <td className="px-4 py-3 text-[var(--muted)]">
                      {s.tests_passed}/{s.tests_total}
                    </td>
                    <td className="px-4 py-3 text-[var(--muted)]">
                      {new Date(s.created_at).toLocaleString()}
                    </td>
                  </tr>
                )
              )}
              {!(submissions && submissions.length) && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[var(--muted)]">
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
