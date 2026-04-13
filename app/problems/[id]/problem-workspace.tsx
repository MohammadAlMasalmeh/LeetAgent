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
    <div className="lc-panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--lc-border-subtle)] bg-[var(--lc-nav)] px-4 py-3">
        <h2 className="text-[14px] font-semibold text-[var(--lc-text)]">Code sandbox</h2>
        {session?.status === 'active' && remainingLabel && (
          <p className="font-mono text-[12px] text-[var(--lc-text-muted)]">
            <span className="text-[var(--lc-text-secondary)]">Time left</span>{' '}
            <span className="text-[var(--lc-brand)]">{remainingLabel}</span>
            <span className="text-[var(--lc-text-muted)]"> / {SESSION_MINUTES}m</span>
          </p>
        )}
      </div>

      <div className="space-y-4 p-4">
        {error && (
          <p className="border border-[var(--lc-danger)]/40 bg-[var(--lc-danger)]/10 px-3 py-2 text-[13px] text-[#fecaca]">
            {error}
          </p>
        )}

        {!session && (
          <>
            <p className="text-[12px] leading-relaxed text-[var(--lc-text-muted)]">
              After the VM is ready, your <span className="text-[var(--lc-text)]">SSH</span> command appears here.
              Use the <span className="text-[var(--lc-text)]">How to solve with your agent</span> panel on the left for
              the full workflow and shell examples.
            </p>
            <button type="button" disabled={busy} onClick={start} className="lc-btn-primary w-full">
              {busy ? 'Starting…' : 'Start session'}
            </button>
          </>
        )}

        {session?.status === 'active' && (
          <div className="space-y-4 text-[13px]">
            <p className="leading-relaxed text-[var(--lc-text-muted)]">
              Connect with your agent using SSH. E2B expects{' '}
              <a
                className="text-[var(--lc-brand)] no-underline hover:underline"
                href="https://e2b.dev/docs/sandbox/ssh-access"
                target="_blank"
                rel="noreferrer"
              >
                websocat
              </a>{' '}
              as documented—install it locally, then run:
            </p>
            <pre className="lc-code-block max-h-[200px] overflow-x-auto overflow-y-auto p-3">{session.ssh_connection}</pre>
            <div className="flex flex-wrap gap-2">
              <CopyButton text={session.ssh_connection} />
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--lc-text-muted)]">
              <span className="text-[var(--lc-text-secondary)]">502 from websocat?</span> The default E2B{' '}
              <code className="text-[11px] text-[var(--lc-text)]">base</code> template has no SSH on 8081. From the repo
              root run <code className="text-[11px] text-[var(--lc-text)]">npm run e2b:template</code>, set{' '}
              <code className="text-[11px] text-[var(--lc-text)]">E2B_SANDBOX_TEMPLATE=agentprep-sandbox</code> in{' '}
              <code className="text-[11px] text-[var(--lc-text)]">.env.local</code>, restart the dev server, then start a
              new session. See{' '}
              <a
                className="text-[var(--lc-brand)] no-underline hover:underline"
                href="https://e2b.dev/docs/sandbox/ssh-access"
                target="_blank"
                rel="noreferrer"
              >
                E2B SSH docs
              </a>
              .
            </p>

            <div className="space-y-3 border-t border-[var(--lc-border-subtle)] pt-4 text-[var(--lc-text-muted)]">
              <div>
                <p className="text-[12px] font-semibold text-[var(--lc-text)]">Claude Code</p>
                <p className="mt-2 text-[11px] leading-relaxed">
                  The SSH command above ends with <code className="text-[var(--lc-text)]">user@…</code> — the part after{' '}
                  <code className="text-[var(--lc-text)]">@</code> is your sandbox id (host). Paste that id into Claude
                  Code; do <span className="text-[var(--lc-text)]">not</span> type angle brackets{' '}
                  <code className="text-[var(--lc-text)]">&lt;like this&gt;</code> — the shell treats{' '}
                  <code className="text-[var(--lc-text)]">&lt;</code> as redirection and errors.
                </p>
                <pre className="lc-code-block mt-2 overflow-x-auto p-3 text-[11px]">
                  {`# example only — use YOUR sandbox id from the command above
claude --ssh user@YOUR_SANDBOX_ID --port 22`}
                </pre>
                <p className="mt-2 text-[11px] leading-relaxed">
                  If your Claude Code build does not support this, open a normal terminal, run the full SSH command
                  above, then start Claude inside the sandbox session.
                </p>
              </div>
              <div>
                <p className="text-[12px] font-semibold text-[var(--lc-text)]">Cursor</p>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-[11px] leading-relaxed">
                  <li>Command Palette → &quot;Remote-SSH: Connect to Host&quot;</li>
                  <li>Use the same SSH command (often via an entry in ~/.ssh/config wrapping ProxyCommand).</li>
                </ol>
              </div>
            </div>

            <button type="button" disabled={busy} onClick={submit} className="lc-btn-secondary w-full">
              {busy ? 'Grading…' : 'Submit'}
            </button>
          </div>
        )}

        {session && session.status !== 'active' && (
          <p className="text-[13px] text-[var(--lc-text-muted)]">This session is {session.status}.</p>
        )}
      </div>
    </div>
  )
}
