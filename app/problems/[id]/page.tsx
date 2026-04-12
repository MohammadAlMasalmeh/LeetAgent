import { notFound } from 'next/navigation'
import Link from 'next/link'
import { tryCreateClient } from '@/lib/supabase/server'
import { DifficultyBadge } from '@/components/difficulty-badge'
import { ProblemWorkspace } from '@/app/problems/[id]/problem-workspace'
import type { ProblemRow, SessionRow } from '@/lib/types'

export default async function ProblemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await tryCreateClient()
  if (!supabase) {
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-8 text-center">
        <h1 className="text-xl font-semibold">Database not configured</h1>
        <p className="text-sm text-[var(--muted)]">
          Add Supabase environment variables to <code className="text-[var(--fg)]">.env.local</code>, run the SQL
          migration, ingest problems, then open this page again.
        </p>
        <Link href="/problems" className="inline-block text-sm text-[var(--accent)] hover:underline">
          ← Back to problems
        </Link>
      </div>
    )
  }
  const { data: problem } = await supabase.from('problems').select('*').eq('id', id).single()
  if (!problem) notFound()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  let initialSession: SessionRow | null = null
  if (user) {
    const { data } = await supabase
      .from('sessions')
      .select('*')
      .eq('problem_id', id)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .maybeSingle()
    initialSession = data as SessionRow | null
  }

  const p = problem as ProblemRow

  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <DifficultyBadge difficulty={p.difficulty} />
          {p.verified ? (
            <span className="text-xs text-emerald-400">Verified</span>
          ) : (
            <span className="text-xs text-[var(--muted)]">Unverified seed</span>
          )}
        </div>
        <h1 className="text-3xl font-semibold">{p.title}</h1>
        <p className="text-sm text-[var(--muted)]">
          Repo <span className="text-[var(--fg)]">{p.repo_name}</span> at commit{' '}
          <code className="rounded bg-black/40 px-1.5 py-0.5 text-xs">{p.base_commit}</code>
        </p>
        <article className="prose prose-invert max-w-none text-sm leading-relaxed">
          <pre className="whitespace-pre-wrap rounded-lg bg-black/40 p-4 font-sans text-[var(--fg)]">
            {p.description}
          </pre>
        </article>
        {p.leaderboard_agent_sample > 0 && (
          <p className="text-xs text-[var(--muted)]">
            <span className="font-medium text-[var(--fg)]">Leaderboard sample: </span>
            {p.leaderboard_resolve_count}/{p.leaderboard_agent_sample} submissions resolved this instance (
            {Math.round(100 * p.leaderboard_pass_rate)}% pass rate in cached SWE-bench experiments — see swebench.com).
          </p>
        )}
        {p.source_notes && (
          <p className="text-xs text-[var(--muted)]">
            <span className="font-medium text-[var(--fg)]">Curation notes: </span>
            {p.source_notes}
          </p>
        )}
        {p.hints?.length ? (
          <details className="rounded-lg border border-[var(--border)] bg-black/20 p-4 text-sm">
            <summary className="cursor-pointer font-medium">Hints</summary>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[var(--muted)]">
              {p.hints.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
      <div>
        {user ? (
          <ProblemWorkspace problemId={p.id} initialSession={initialSession} />
        ) : (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 text-sm text-[var(--muted)]">
            <a href="/login" className="font-medium text-[var(--accent)] hover:underline">
              Sign in with GitHub
            </a>{' '}
            to start a sandbox session for this problem.
          </div>
        )}
      </div>
    </div>
  )
}
