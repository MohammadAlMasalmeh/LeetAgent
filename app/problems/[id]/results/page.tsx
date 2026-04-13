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
        <Link
          href={`/problems/${problemId}`}
          className="text-[13px] text-[var(--lc-text-muted)] no-underline hover:text-[var(--lc-brand)]"
        >
          ← {p.title}
        </Link>
        <h1 className="mt-4 text-[26px] font-semibold tracking-tight text-[var(--lc-text)]">Submission</h1>
        <p className="mt-2 flex flex-wrap items-center gap-3 text-[13px] text-[var(--lc-text-muted)]">
          <DifficultyBadge difficulty={p.difficulty} />
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="lc-panel p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--lc-text-muted)]">Verdict</p>
          <p className={`mt-1 text-[22px] font-semibold ${s.passed ? 'text-[var(--lc-success)]' : 'text-[var(--lc-danger)]'}`}>
            {s.passed ? 'Accepted' : 'Failed'}
          </p>
        </div>
        <div className="lc-panel p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--lc-text-muted)]">Tests</p>
          <p className="mt-1 font-mono text-[22px] font-semibold text-[var(--lc-text)]">
            {s.tests_passed} / {s.tests_total}
          </p>
        </div>
        <div className="lc-panel p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--lc-text-muted)]">Time</p>
          <p className="mt-1 font-mono text-[22px] font-semibold text-[var(--lc-text)]">{s.time_taken_secs}s</p>
        </div>
      </div>

      <div>
        <h2 className="text-[15px] font-semibold text-[var(--lc-text)]">Stdout / grader</h2>
        <pre className="lc-code-block mt-3 max-h-[min(480px,55vh)] overflow-auto p-4 text-[11px] leading-relaxed">
          {s.grader_output}
        </pre>
      </div>

      <Link href={`/problems/${problemId}`} className="lc-btn-secondary inline-flex no-underline">
        Back to problem
      </Link>
    </div>
  )
}
