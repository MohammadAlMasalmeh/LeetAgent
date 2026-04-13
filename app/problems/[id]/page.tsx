import { notFound } from 'next/navigation'
import Link from 'next/link'
import { tryCreateClient } from '@/lib/supabase/server'
import { DifficultyBadge } from '@/components/difficulty-badge'
import { ProblemWorkflowGuide } from '@/components/problem-workflow-guide'
import { ProblemWorkspace } from '@/app/problems/[id]/problem-workspace'
import type { ProblemRow, SessionRow } from '@/lib/types'

export default async function ProblemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await tryCreateClient()
  if (!supabase) {
    return (
      <div className="lc-panel mx-auto max-w-md space-y-4 p-8 text-center">
        <h1 className="text-[18px] font-semibold text-[var(--lc-text)]">Database not configured</h1>
        <p className="text-[13px] leading-relaxed text-[var(--lc-text-muted)]">
          Add Supabase environment variables to <code className="text-[var(--lc-text)]">.env.local</code>, run the SQL
          migration, ingest problems, then open this page again.
        </p>
        <Link href="/problems" className="inline-block text-[13px] text-[var(--lc-brand)] no-underline hover:underline">
          ← Problems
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
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,420px)] lg:items-start">
      <div className="min-w-0 space-y-5">
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--lc-border-subtle)] pb-4">
          <DifficultyBadge difficulty={p.difficulty} />
          {p.verified ? (
            <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--lc-success)]">
              Verified
            </span>
          ) : (
            <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--lc-text-muted)]">
              Unverified seed
            </span>
          )}
        </div>
        <h1 className="text-balance text-[24px] font-semibold leading-snug tracking-tight text-[var(--lc-text)] sm:text-[28px]">
          {p.title}
        </h1>
        <p className="text-[13px] text-[var(--lc-text-muted)]">
          <span className="text-[var(--lc-text-secondary)]">{p.repo_name}</span>
          <span className="mx-2 text-[var(--lc-border)]">·</span>
          <span className="font-mono text-[12px] text-[var(--lc-text-secondary)]">{p.base_commit}</span>
        </p>
        <ProblemWorkflowGuide repoName={p.repo_name} baseCommit={p.base_commit} signedIn={Boolean(user)} />
        <div className="lc-panel overflow-hidden">
          <div className="border-b border-[var(--lc-border-subtle)] bg-[var(--lc-nav)] px-4 py-2.5">
            <span className="text-[12px] font-medium text-[var(--lc-text-muted)]">Description (issue text)</span>
          </div>
          <div className="p-4">
            <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-[var(--lc-text-secondary)]">
              {p.description}
            </pre>
          </div>
        </div>
        {p.leaderboard_agent_sample > 0 && (
          <p className="text-[12px] leading-relaxed text-[var(--lc-text-muted)]">
            <span className="font-medium text-[var(--lc-text-secondary)]">Leaderboard sample: </span>
            {p.leaderboard_resolve_count}/{p.leaderboard_agent_sample} submissions resolved this instance (
            {Math.round(100 * p.leaderboard_pass_rate)}% pass rate in cached SWE-bench experiments — see swebench.com).
          </p>
        )}
        {p.source_notes && (
          <p className="text-[12px] leading-relaxed text-[var(--lc-text-muted)]">
            <span className="font-medium text-[var(--lc-text-secondary)]">Curation notes: </span>
            {p.source_notes}
          </p>
        )}
        {p.hints?.length ? (
          <details className="lc-panel group text-[13px]">
            <summary className="cursor-pointer list-none px-4 py-3 font-medium text-[var(--lc-text)] marker:hidden [&::-webkit-details-marker]:hidden">
              <span className="inline-block text-[var(--lc-brand)] transition-transform duration-200 group-open:rotate-90">
                ▸
              </span>
              <span className="ml-2">Hints</span>
            </summary>
            <ul className="space-y-2 border-t border-[var(--lc-border-subtle)] px-4 py-3 pl-8 text-[var(--lc-text-muted)] [list-style:disc]">
              {p.hints.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
      <div className="min-w-0 lg:sticky lg:top-[68px]">
        {user ? (
          <ProblemWorkspace problemId={p.id} initialSession={initialSession} />
        ) : (
          <div className="lc-panel p-5 text-[13px] leading-relaxed text-[var(--lc-text-muted)]">
            <p>
              <a href="/login" className="font-medium text-[var(--lc-brand)] no-underline hover:underline">
                Sign in with GitHub
              </a>{' '}
              to start a sandbox and get an SSH command.
            </p>
            <p className="mt-3 text-[12px]">
              Workflow and shell examples are in <span className="text-[var(--lc-text)]">How to solve with your agent</span>{' '}
              on the left.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
