'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CopyButton } from '@/components/copy-button'
import { SESSION_MINUTES } from '@/lib/constants'
import type { SessionRow } from '@/lib/types'

type Props = {
  problemId: string
  initialSession: SessionRow | null
}

export function ProblemWorkspace({ problemId, initialSession }: Props) {
  const router = useRouter()
  const [session, setSession] = useState<SessionRow | null>(initialSession)
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refreshStatus = useCallback(async () => {
    if (!session || session.status !== 'active') return
    const res = await fetch(`/api/sessions/${session.id}/status`)
    if (!res.ok) return
    const j = await res.json()
    if (j.endsAt) setEndsAt(new Date(j.endsAt).getTime())
  }, [session])

  useEffect(() => {
    if (initialSession) setSession(initialSession)
  }, [initialSession])

  useEffect(() => {
    void refreshStatus()
  }, [refreshStatus])

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const remainingLabel = useMemo(() => {
    if (!endsAt) return null
    const ms = Math.max(0, endsAt - now)
    const m = Math.floor(ms / 60000)
    const s = Math.floor((ms % 60000) / 1000)
    return `${m}:${s.toString().padStart(2, '0')}`
  }, [endsAt, now])

  const start = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/sessions/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ problemId }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error ?? 'Could not start session')
      router.refresh()
      setSession({
        id: j.sessionId,
        user_id: '',
        problem_id: problemId,
        e2b_sandbox_id: j.sandboxId,
        ssh_connection: j.sshConnection,
        status: 'active',
        started_at: new Date().toISOString(),
        submitted_at: null,
      })
      if (j.expiresAt) setEndsAt(new Date(j.expiresAt).getTime())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error')
    } finally {
      setBusy(false)
    }
  }

  const submit = async () => {
    if (!session) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/sessions/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: session.id }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error ?? 'Submit failed')
      router.push(`/problems/${problemId}/results?submission=${j.submissionId}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6 rounded-xl border border-[var(--border)] bg-[var(--card)] p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">Session</h2>
        {session?.status === 'active' && remainingLabel && (
          <p className="text-sm text-[var(--muted)]">
            Time left: <span className="font-mono text-[var(--fg)]">{remainingLabel}</span> /{' '}
            {SESSION_MINUTES}m
          </p>
        )}
      </div>

      {error && (
        <p className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
          {error}
        </p>
      )}

      {!session && (
        <button
          type="button"
          disabled={busy}
          onClick={start}
          className="w-full rounded-lg bg-[var(--accent)] py-3 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          {busy ? 'Starting…' : 'Start session'}
        </button>
      )}

      {session?.status === 'active' && (
        <div className="space-y-4 text-sm">
          <p className="text-[var(--muted)]">
            Connect with your agent using SSH. E2B expects{' '}
            <a
              className="text-[var(--accent)] underline"
              href="https://e2b.dev/docs/sandbox/ssh-access"
              target="_blank"
              rel="noreferrer"
            >
              websocat
            </a>{' '}
            as documented—install it locally, then run:
          </p>
          <pre className="overflow-x-auto rounded-lg bg-black/50 p-4 text-xs leading-relaxed text-[var(--fg)]">
            {session.ssh_connection}
          </pre>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={session.ssh_connection} />
          </div>

          <div className="space-y-2 border-t border-[var(--border)] pt-4 text-[var(--muted)]">
            <p className="font-medium text-[var(--fg)]">Claude Code</p>
            <pre className="overflow-x-auto rounded-lg bg-black/40 p-3 text-xs">
              claude --ssh user@&lt;sandbox-host&gt; --port &lt;port&gt;
            </pre>
            <p className="text-xs">
              If your Claude Code build supports SSH flags, point them at the same host and port your SSH
              config resolves to after websocat. Otherwise use a plain terminal SSH session and run Claude
              inside the sandbox.
            </p>
            <p className="font-medium text-[var(--fg)]">Cursor</p>
            <ol className="list-decimal space-y-1 pl-5 text-xs">
              <li>Command Palette → &quot;Remote-SSH: Connect to Host&quot;</li>
              <li>Use the same SSH command (often via an entry in ~/.ssh/config wrapping ProxyCommand).</li>
            </ol>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={submit}
            className="w-full rounded-lg border border-[var(--border)] py-3 text-sm font-semibold hover:bg-white/5 disabled:opacity-50"
          >
            {busy ? 'Grading…' : 'Submit for grading'}
          </button>
        </div>
      )}

      {session && session.status !== 'active' && (
        <p className="text-sm text-[var(--muted)]">This session is {session.status}.</p>
      )}
    </div>
  )
}
