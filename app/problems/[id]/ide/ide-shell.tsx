'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { DifficultyBadge } from '@/components/difficulty-badge'
import { SANDBOX_PYTHON, SANDBOX_REPO_DIR, SESSION_MINUTES } from '@/lib/constants'
import type { ProblemRow, SessionRow } from '@/lib/types'
import { IdeLayout } from './ide-layout'
import { FileTree } from './file-tree'
import { CodeEditor } from './code-editor'
import { TerminalPanel, type TerminalHandle } from './terminal-panel'
import { ChatPanel } from './chat-panel'
import { readNdjsonStream } from './ndjson'

type Props = {
  problem: ProblemRow
  initialSession: SessionRow | null
}

type OpenFile = {
  original: string
  current: string
  binary: boolean
}

type ExecEvent =
  | { type: 'stdout'; data: string }
  | { type: 'stderr'; data: string }
  | { type: 'exit'; code: number }
  | { type: 'error'; error?: string; message?: string }

export function IdeShell({ problem, initialSession }: Props) {
  const router = useRouter()
  const [session, setSession] = useState<SessionRow | null>(initialSession)
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [startBusy, setStartBusy] = useState(false)
  const [submitBusy, setSubmitBusy] = useState(false)
  const [topError, setTopError] = useState<string | null>(null)
  const autoStartedRef = useRef(false)

  const [files, setFiles] = useState<string[]>([])
  const [filesLoading, setFilesLoading] = useState(false)
  const [openFiles, setOpenFiles] = useState<Record<string, OpenFile>>({})
  const [activeFile, setActiveFile] = useState<string | null>(null)
  const [fileBusy, setFileBusy] = useState(false)
  const [savingPath, setSavingPath] = useState<string | null>(null)

  const [running, setRunning] = useState(false)
  const [cmdInput, setCmdInput] = useState('')
  const termRef = useRef<TerminalHandle>(null)
  const runAbortRef = useRef<AbortController | null>(null)

  const sessionId = session?.id ?? null

  // Clock
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  // Session expiry fetch
  const refreshStatus = useCallback(async () => {
    if (!session || session.status !== 'active') return
    try {
      const res = await fetch(`/api/sessions/${session.id}/status`)
      if (!res.ok) return
      const j = await res.json()
      if (j.endsAt) setEndsAt(new Date(j.endsAt).getTime())
    } catch {
      /* ignore */
    }
  }, [session])

  useEffect(() => {
    void refreshStatus()
  }, [refreshStatus])

  const remainingLabel = useMemo(() => {
    if (!endsAt) return null
    const ms = Math.max(0, endsAt - now)
    const m = Math.floor(ms / 60000)
    const s = Math.floor((ms % 60000) / 1000)
    return `${m}:${s.toString().padStart(2, '0')}`
  }, [endsAt, now])

  // Load file tree when session arrives
  const loadFileTree = useCallback(async (sid: string) => {
    setFilesLoading(true)
    try {
      const res = await fetch('/api/sandbox/files/tree', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sid }),
      })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j.error ?? `Tree fetch failed (${res.status})`)
      }
      const j = (await res.json()) as { files: string[] }
      setFiles(j.files ?? [])
    } catch (e) {
      setTopError(e instanceof Error ? e.message : 'Failed to load files')
    } finally {
      setFilesLoading(false)
    }
  }, [])

  useEffect(() => {
    if (sessionId) void loadFileTree(sessionId)
  }, [sessionId, loadFileTree])

  const openFile = useCallback(
    async (path: string) => {
      if (!sessionId) return
      setActiveFile(path)
      if (openFiles[path]) return
      setFileBusy(true)
      try {
        const res = await fetch('/api/sandbox/files/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, path }),
        })
        if (!res.ok) {
          const j = await res.json().catch(() => ({}))
          throw new Error(j.error ?? `Read failed (${res.status})`)
        }
        const j = (await res.json()) as { content: string; encoding?: string }
        const binary = j.encoding === 'base64'
        setOpenFiles((prev) => ({
          ...prev,
          [path]: { original: j.content, current: j.content, binary },
        }))
      } catch (e) {
        setTopError(e instanceof Error ? e.message : 'Failed to read file')
      } finally {
        setFileBusy(false)
      }
    },
    [sessionId, openFiles],
  )

  const saveActive = useCallback(async () => {
    if (!sessionId || !activeFile) return
    const f = openFiles[activeFile]
    if (!f || f.binary) return
    if (f.current === f.original) return
    setSavingPath(activeFile)
    try {
      const res = await fetch('/api/sandbox/files/write', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, path: activeFile, content: f.current }),
      })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j.error ?? `Save failed (${res.status})`)
      }
      setOpenFiles((prev) => {
        const cur = prev[activeFile]
        if (!cur) return prev
        return { ...prev, [activeFile]: { ...cur, original: cur.current } }
      })
    } catch (e) {
      setTopError(e instanceof Error ? e.message : 'Failed to save file')
    } finally {
      setSavingPath(null)
    }
  }, [sessionId, activeFile, openFiles])

  const dirtyPaths = useMemo(() => {
    const s = new Set<string>()
    for (const [p, f] of Object.entries(openFiles)) {
      if (!f.binary && f.current !== f.original) s.add(p)
    }
    return s
  }, [openFiles])

  // Run a command and stream into terminal
  const runCommand = useCallback(
    async (cmd: string) => {
      if (!sessionId || running || !cmd.trim()) return
      setRunning(true)
      termRef.current?.append('system', `$ ${cmd}\n`)
      const controller = new AbortController()
      runAbortRef.current = controller
      try {
        const res = await fetch('/api/sandbox/exec', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, cmd, cwd: SANDBOX_REPO_DIR }),
          signal: controller.signal,
        })
        if (!res.ok) {
          const j = await res.json().catch(() => ({}))
          throw new Error(j.error ?? `Exec failed (${res.status})`)
        }
        await readNdjsonStream<ExecEvent>(
          res,
          (evt) => {
            if (evt.type === 'stdout') termRef.current?.append('stdout', evt.data)
            else if (evt.type === 'stderr') termRef.current?.append('stderr', evt.data)
            else if (evt.type === 'exit')
              termRef.current?.append('system', `\n[exit ${evt.code}]\n`)
            else if (evt.type === 'error')
              termRef.current?.append('stderr', `\n[error] ${evt.error ?? evt.message ?? 'unknown'}\n`)
          },
          (e) => {
            // eslint-disable-next-line no-console
            console.error('exec parse error', e)
          },
        )
      } catch (e) {
        termRef.current?.append('stderr', `\n[error] ${e instanceof Error ? e.message : 'exec failed'}\n`)
      } finally {
        setRunning(false)
        runAbortRef.current = null
      }
    },
    [sessionId, running],
  )

  const runTests = useCallback(() => {
    const target = (problem.test_patch ?? '').trim()
    const cmd = target
      ? `${SANDBOX_PYTHON} -m pytest ${target} --tb=short -q`
      : `${SANDBOX_PYTHON} -m pytest --tb=short -q`
    void runCommand(cmd)
  }, [problem.test_patch, runCommand])

  // Keyboard: Cmd/Ctrl+S global fallback (Monaco handles it when focused)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void saveActive()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [saveActive])

  const startSession = useCallback(async () => {
    setStartBusy(true)
    setTopError(null)
    try {
      const res = await fetch('/api/sessions/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ problemId: problem.id }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error ?? 'Could not start session')
      router.refresh()
      const newSession: SessionRow = {
        id: j.sessionId,
        user_id: '',
        problem_id: problem.id,
        e2b_sandbox_id: j.sandboxId,
        ssh_connection: j.sshConnection ?? '',
        status: 'active',
        started_at: new Date().toISOString(),
        submitted_at: null,
      }
      setSession(newSession)
      if (j.expiresAt) setEndsAt(new Date(j.expiresAt).getTime())
    } catch (e) {
      setTopError(e instanceof Error ? e.message : 'Error starting session')
    } finally {
      setStartBusy(false)
    }
  }, [problem.id, router])

  // Auto-start on mount: LeetCode-style "open problem → sandbox is ready"
  useEffect(() => {
    if (autoStartedRef.current) return
    if (session) return
    autoStartedRef.current = true
    void startSession()
  }, [session, startSession])

  const submit = useCallback(async () => {
    if (!session) return
    setSubmitBusy(true)
    setTopError(null)
    try {
      const res = await fetch('/api/sessions/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: session.id }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error ?? 'Submit failed')
      router.push(`/problems/${problem.id}/results?submission=${j.submissionId}`)
    } catch (e) {
      setTopError(e instanceof Error ? e.message : 'Submit error')
    } finally {
      setSubmitBusy(false)
    }
  }, [session, problem.id, router])

  const activeOpenFile = activeFile ? openFiles[activeFile] : null

  const description = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-[var(--lc-border-subtle)] bg-[var(--lc-nav)] px-3 py-2 text-[12px]">
        <span className="font-semibold text-[var(--lc-text)]">Problem</span>
        <DifficultyBadge difficulty={problem.difficulty} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-4">
        <h1 className="text-[16px] font-semibold leading-snug text-[var(--lc-text)]">{problem.title}</h1>
        <p className="mt-1 text-[12px] text-[var(--lc-text-muted)]">
          <span className="text-[var(--lc-text-secondary)]">{problem.repo_name}</span>
          <span className="mx-2 text-[var(--lc-border)]">·</span>
          <span className="font-mono text-[var(--lc-text-secondary)]">{problem.base_commit}</span>
        </p>
        <div className="mt-4 text-[13px] leading-relaxed text-[var(--lc-text-secondary)] [&_a]:text-[var(--lc-brand)] [&_code]:rounded [&_code]:bg-[var(--lc-nav)] [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[12px] [&_code]:text-[var(--lc-text)] [&_h1]:mt-4 [&_h1]:text-[15px] [&_h1]:font-semibold [&_h1]:text-[var(--lc-text)] [&_h2]:mt-4 [&_h2]:text-[14px] [&_h2]:font-semibold [&_h2]:text-[var(--lc-text)] [&_h3]:mt-3 [&_h3]:text-[13px] [&_h3]:font-semibold [&_h3]:text-[var(--lc-text)] [&_li]:ml-5 [&_li]:list-disc [&_p]:mt-2 [&_pre]:mt-2 [&_pre]:overflow-x-auto [&_pre]:rounded [&_pre]:bg-[var(--lc-nav)] [&_pre]:p-3 [&_pre]:text-[12px]">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              img: () => null,
            }}
          >
            {problem.description}
          </ReactMarkdown>
        </div>
        {problem.hints?.length ? (
          <div className="mt-5">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-[var(--lc-text-muted)]">Hints</p>
            <ul className="mt-2 space-y-2 pl-5 text-[13px] text-[var(--lc-text-muted)] [list-style:disc]">
              {problem.hints.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {problem.source_notes && (
          <p className="mt-4 text-[12px] leading-relaxed text-[var(--lc-text-muted)]">
            <span className="font-medium text-[var(--lc-text-secondary)]">Notes: </span>
            {problem.source_notes}
          </p>
        )}
      </div>
    </div>
  )

  const editor = (
    <div className="flex h-full min-h-0 flex-col">
      {/* Top bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--lc-border-subtle)] bg-[var(--lc-nav)] px-3 py-2 text-[12px]">
        <span className="truncate font-mono text-[var(--lc-text-secondary)]">
          {activeFile ?? 'No file open'}
          {activeFile && dirtyPaths.has(activeFile) && (
            <span className="ml-1 text-[var(--lc-brand)]">●</span>
          )}
        </span>
        <div className="flex-1" />
        {sessionId && remainingLabel && (
          <span className="font-mono text-[12px] text-[var(--lc-text-muted)]">
            <span className="text-[var(--lc-text-secondary)]">Time</span>{' '}
            <span className="text-[var(--lc-brand)]">{remainingLabel}</span>
            <span className="text-[var(--lc-text-muted)]"> / {SESSION_MINUTES}m</span>
          </span>
        )}
        <button
          type="button"
          onClick={() => void saveActive()}
          disabled={!activeFile || !activeOpenFile || activeOpenFile.binary || !dirtyPaths.has(activeFile)}
          className="rounded border border-[var(--lc-border-subtle)] px-2.5 py-1 text-[12px] text-[var(--lc-text-secondary)] hover:border-[var(--lc-text-muted)] disabled:opacity-40"
        >
          {savingPath === activeFile ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          onClick={runTests}
          disabled={!sessionId || running}
          className="lc-btn-secondary h-[30px] px-3 text-[12px]"
        >
          {running ? 'Running…' : 'Run tests'}
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={!sessionId || submitBusy}
          className="lc-btn-primary h-[30px] px-3 text-[12px]"
        >
          {submitBusy ? 'Grading…' : 'Submit'}
        </button>
      </div>

      {/* Error + retry when auto-start failed */}
      {!sessionId && !startBusy && topError && (
        <div className="flex items-center justify-between gap-3 border-b border-[var(--lc-danger)]/40 bg-[var(--lc-danger)]/10 px-3 py-2 text-[12px] text-[#fecaca]">
          <span className="truncate">{topError}</span>
          <button
            type="button"
            onClick={() => void startSession()}
            className="lc-btn-primary h-[26px] shrink-0 px-3 text-[12px]"
          >
            Retry
          </button>
        </div>
      )}
      {sessionId && topError && (
        <div className="border-b border-[var(--lc-danger)]/40 bg-[var(--lc-danger)]/10 px-3 py-1.5 text-[12px] text-[#fecaca]">
          {topError}
        </div>
      )}

      {/* Split: file tree + editor */}
      <div className="flex min-h-0 flex-1">
        <div className="w-[200px] shrink-0 border-r border-[var(--lc-border-subtle)]">
          <FileTree
            files={files}
            activePath={activeFile}
            dirtyPaths={dirtyPaths}
            onSelect={openFile}
            loading={filesLoading}
          />
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-[1_1_70%]">
            {activeFile && activeOpenFile ? (
              <>
                {activeOpenFile.binary && (
                  <div className="border-b border-[var(--lc-border-subtle)] bg-[var(--lc-surface)] px-3 py-1.5 text-[12px] text-[var(--lc-text-muted)]">
                    Binary file — read-only preview.
                  </div>
                )}
                <CodeEditor
                  path={activeFile}
                  value={activeOpenFile.current}
                  readOnly={activeOpenFile.binary}
                  onChange={(val) =>
                    setOpenFiles((prev) => {
                      const cur = prev[activeFile]
                      if (!cur) return prev
                      return { ...prev, [activeFile]: { ...cur, current: val } }
                    })
                  }
                  onSave={() => void saveActive()}
                />
              </>
            ) : (
              <div className="flex h-full items-center justify-center text-[12px] text-[var(--lc-text-muted)]">
                {fileBusy
                  ? 'Loading file…'
                  : sessionId
                    ? 'Select a file to edit'
                    : startBusy
                      ? (
                        <div className="flex flex-col items-center gap-3 text-center">
                          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--lc-border-subtle)] border-t-[var(--lc-brand)]" />
                          <div>
                            <div className="text-[13px] text-[var(--lc-text)]">Preparing sandbox…</div>
                            <div className="mt-1 text-[11px]">Cloning repo and installing dependencies. Usually 30–60s.</div>
                          </div>
                        </div>
                      )
                      : 'Sandbox not ready'}
              </div>
            )}
          </div>

          {/* Cmd bar */}
          <div className="flex items-center gap-2 border-t border-[var(--lc-border-subtle)] bg-[var(--lc-surface)] px-2 py-1.5">
            <span className="font-mono text-[12px] text-[var(--lc-text-muted)]">$</span>
            <input
              value={cmdInput}
              onChange={(e) => setCmdInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  const v = cmdInput
                  setCmdInput('')
                  void runCommand(v)
                }
              }}
              placeholder={sessionId ? 'Run cmd… (Enter)' : 'Start a session to run commands'}
              disabled={!sessionId || running}
              className="flex-1 rounded border border-[var(--lc-border-subtle)] bg-[var(--lc-page)] px-2 py-1 font-mono text-[12px] text-[var(--lc-text)] outline-none placeholder:text-[var(--lc-text-muted)] focus:border-[var(--lc-brand)]"
            />
          </div>

          {/* Terminal */}
          <div className="min-h-0 flex-[1_1_30%]">
            <TerminalPanel ref={termRef} running={running} />
          </div>
        </div>
      </div>
    </div>
  )

  const chat = <ChatPanel sessionId={sessionId} />

  return <IdeLayout description={description} editor={editor} chat={chat} />
}
