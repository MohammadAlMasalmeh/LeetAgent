import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { tryCreateClient } from '@/lib/supabase/server'
import { DifficultyBadge } from '@/components/difficulty-badge'
import type { ProblemRow, SubmissionRow } from '@/lib/types'

export default async function ResultsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ submission?: string }>
}) {
  const { id: problemId } = await params
  const { submission: submissionId } = await searchParams
  if (!submissionId) {
    redirect(`/problems/${problemId}`)
  }

  const supabase = await tryCreateClient()
  if (!supabase) redirect('/problems')
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: submission } = await supabase
    .from('submissions')
    .select('*')
    .eq('id', submissionId)
    .eq('user_id', user.id)
    .eq('problem_id', problemId)
    .single()

  if (!submission) notFound()

  const { data: problem } = await supabase.from('problems').select('*').eq('id', problemId).single()
  if (!problem) notFound()

  const s = submission as SubmissionRow
  const p = problem as ProblemRow

  return (
    <div className="space-y-8">
      <div>
        <Link href={`/problems/${problemId}`} className="text-sm text-[var(--accent)] hover:underline">
          ← Back to problem
        </Link>
        <h1 className="mt-4 text-3xl font-semibold">Results</h1>
        <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-[var(--muted)]">
          <span>{p.title}</span>
          <DifficultyBadge difficulty={p.difficulty} />
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <p className="text-xs uppercase tracking-wide text-[var(--muted)]">Outcome</p>
          <p className={`mt-2 text-2xl font-semibold ${s.passed ? 'text-emerald-400' : 'text-rose-400'}`}>
            {s.passed ? 'Passed' : 'Failed'}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <p className="text-xs uppercase tracking-wide text-[var(--muted)]">Tests</p>
          <p className="mt-2 text-2xl font-semibold">
            {s.tests_passed} / {s.tests_total}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <p className="text-xs uppercase tracking-wide text-[var(--muted)]">Time</p>
          <p className="mt-2 text-2xl font-semibold">{s.time_taken_secs}s</p>
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold">Grader output</h2>
        <pre className="mt-3 max-h-[480px] overflow-auto rounded-xl border border-[var(--border)] bg-black/50 p-4 text-xs leading-relaxed">
          {s.grader_output}
        </pre>
      </div>

      <Link
        href={`/problems/${problemId}`}
        className="inline-block rounded-lg border border-[var(--border)] px-5 py-2 text-sm font-medium hover:bg-white/5"
      >
        Retry problem
      </Link>
    </div>
  )
}
