import { notFound } from 'next/navigation'
import Link from 'next/link'
import { tryCreateClient } from '@/lib/supabase/server'
import { IdeShell } from '@/app/problems/[id]/ide/ide-shell'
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

  if (!user) {
    return (
      <div className="lc-panel mx-auto max-w-md space-y-4 p-8 text-center">
        <h1 className="text-[18px] font-semibold text-[var(--lc-text)]">Sign in required</h1>
        <p className="text-[13px] leading-relaxed text-[var(--lc-text-muted)]">
          <Link href="/login" className="font-medium text-[var(--lc-brand)] no-underline hover:underline">
            Sign in with GitHub
          </Link>{' '}
          to open the sandbox IDE and start a session.
        </p>
        <Link href="/problems" className="inline-block text-[13px] text-[var(--lc-text-muted)] no-underline hover:underline">
          ← Problems
        </Link>
      </div>
    )
  }

  let initialSession: SessionRow | null = null
  const { data } = await supabase
    .from('sessions')
    .select('*')
    .eq('problem_id', id)
    .eq('user_id', user.id)
    .eq('status', 'active')
    .maybeSingle()
  initialSession = data as SessionRow | null

  const p = problem as ProblemRow

  // Full-bleed IDE below the site nav (~56px tall).
  return (
    <div className="fixed inset-x-0 bottom-0 top-[56px] bg-[var(--lc-page)]">
      <IdeShell problem={p} initialSession={initialSession} />
    </div>
  )
}
