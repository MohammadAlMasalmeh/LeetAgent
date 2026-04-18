'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { readNdjsonStream } from './ndjson'

type ToolEvent = {
  kind: 'tool'
  id: string
  name: string
  input?: Record<string, unknown>
  result?: string
  error?: string
  done: boolean
}

type TextEvent = { kind: 'text'; text: string }
type AssistantPart = TextEvent | ToolEvent

type ChatMessage =
  | { role: 'user'; content: string; id: string }
  | { role: 'assistant'; parts: AssistantPart[]; id: string; streaming: boolean; error?: string }

type AgentEvent =
  | { type: 'text'; text?: string; data?: string; content?: string }
  | {
      type: 'tool_use'
      id?: string
      tool_use_id?: string
      name?: string
      tool?: string
      input?: Record<string, unknown>
    }
  | {
      type: 'tool_result'
      id?: string
      tool_use_id?: string
      content?: string
      output?: string
      is_error?: boolean
      error?: string
    }
  | { type: 'done' }
  | { type: 'error'; error?: string; message?: string }

type Props = {
  sessionId: string | null
}

function shortForm(name: string, input: Record<string, unknown> | undefined): string {
  const n = name.toLowerCase()
  const path =
    (typeof input?.path === 'string' && input.path) ||
    (typeof input?.file === 'string' && input.file) ||
    (typeof input?.file_path === 'string' && input.file_path) ||
    ''
  const cmd = (typeof input?.cmd === 'string' && input.cmd) || (typeof input?.command === 'string' && input.command) || ''
  if (n.includes('read')) return `Read file: ${path || '(unknown)'}`
  if (n.includes('write') || n.includes('edit')) return `Edit file: ${path || '(unknown)'}`
  if (n.includes('exec') || n.includes('bash') || n.includes('run')) return `Ran: ${cmd || '(command)'}`
  return name
}

function toolIcon(name: string): string {
  const n = name.toLowerCase()
  if (n.includes('read')) return '📖'
  if (n.includes('write') || n.includes('edit')) return '✏️'
  if (n.includes('exec') || n.includes('bash') || n.includes('run')) return '▶'
  return '🔧'
}

export function ChatPanel({ sessionId }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const autosize = useCallback(() => {
    const el = taRef.current
    if (!el) return
    el.style.height = 'auto'
    const lineHeight = 20
    const min = lineHeight * 1 + 16
    const max = lineHeight * 6 + 16
    el.style.height = `${Math.min(max, Math.max(min, el.scrollHeight))}px`
  }, [])

  useEffect(() => {
    autosize()
  }, [input, autosize])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [messages])

  const canSend = useMemo(
    () => !streaming && input.trim().length > 0 && !!sessionId,
    [streaming, input, sessionId],
  )

  const send = useCallback(async () => {
    if (!sessionId) {
      setError('Start a session before chatting with the agent.')
      return
    }
    const text = input.trim()
    if (!text || streaming) return
    setError(null)
    const userMsg: ChatMessage = { role: 'user', content: text, id: `u-${Date.now()}` }
    const assistantId = `a-${Date.now()}`
    const assistantMsg: ChatMessage = { role: 'assistant', parts: [], id: assistantId, streaming: true }
    const nextMessages = [...messages, userMsg, assistantMsg]
    setMessages(nextMessages)
    setInput('')
    setStreaming(true)

    const payloadMessages = nextMessages
      .filter((m) => m.id !== assistantId)
      .map((m) =>
        m.role === 'user'
          ? { role: 'user', content: m.content }
          : {
              role: 'assistant',
              content: m.parts
                .map((p) => (p.kind === 'text' ? p.text : ''))
                .join(''),
            },
      )

    const controller = new AbortController()
    abortRef.current = controller

    const appendText = (chunk: string) => {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== assistantId || m.role !== 'assistant') return m
          const parts = [...m.parts]
          const last = parts[parts.length - 1]
          if (last && last.kind === 'text') {
            parts[parts.length - 1] = { kind: 'text', text: last.text + chunk }
          } else {
            parts.push({ kind: 'text', text: chunk })
          }
          return { ...m, parts }
        }),
      )
    }

    const upsertTool = (
      id: string,
      update: Partial<Omit<ToolEvent, 'kind' | 'id'>> & { name?: string },
    ) => {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== assistantId || m.role !== 'assistant') return m
          const parts = [...m.parts]
          const idx = parts.findIndex((p) => p.kind === 'tool' && p.id === id)
          if (idx >= 0) {
            const existing = parts[idx] as ToolEvent
            parts[idx] = { ...existing, ...update }
          } else {
            parts.push({
              kind: 'tool',
              id,
              name: update.name ?? 'tool',
              input: update.input,
              result: update.result,
              error: update.error,
              done: update.done ?? false,
            })
          }
          return { ...m, parts }
        }),
      )
    }

    const finish = (errMessage?: string) => {
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== assistantId || m.role !== 'assistant') return m
          return { ...m, streaming: false, error: errMessage }
        }),
      )
      setStreaming(false)
      abortRef.current = null
    }

    try {
      const res = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, messages: payloadMessages }),
        signal: controller.signal,
      })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j.error ?? `Chat error (${res.status})`)
      }
      await readNdjsonStream<AgentEvent>(
        res,
        (evt) => {
          if (evt.type === 'text') {
            const t = evt.text ?? evt.data ?? evt.content ?? ''
            if (t) appendText(t)
          } else if (evt.type === 'tool_use') {
            const id = evt.id ?? evt.tool_use_id ?? `tool-${Math.random().toString(36).slice(2)}`
            upsertTool(id, { name: evt.name ?? evt.tool ?? 'tool', input: evt.input })
          } else if (evt.type === 'tool_result') {
            const id = evt.id ?? evt.tool_use_id ?? ''
            if (!id) return
            upsertTool(id, {
              result: evt.content ?? evt.output ?? '',
              error: evt.is_error ? (evt.error ?? evt.content ?? 'Tool error') : undefined,
              done: true,
            })
          } else if (evt.type === 'done') {
            finish()
          } else if (evt.type === 'error') {
            finish(evt.error ?? evt.message ?? 'Agent error')
          }
        },
        (e) => {
          // eslint-disable-next-line no-console
          console.error('chat stream parse error', e)
        },
      )
      finish()
    } catch (e) {
      finish(e instanceof Error ? e.message : 'Chat failed')
      setError(e instanceof Error ? e.message : 'Chat failed')
    }
  }, [input, messages, sessionId, streaming])

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--lc-page)]">
      <div className="flex items-center justify-between border-b border-[var(--lc-border-subtle)] bg-[var(--lc-nav)] px-3 py-2 text-[12px]">
        <span className="font-semibold text-[var(--lc-text)]">Agent</span>
        <span className="text-[var(--lc-text-muted)]">{sessionId ? 'Connected' : 'No session'}</span>
      </div>
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto p-3">
        {messages.length === 0 && (
          <div className="mt-6 text-center text-[12px] text-[var(--lc-text-muted)]">
            Ask the agent to read files, edit code, or run commands.
          </div>
        )}
        <div className="flex flex-col gap-3">
          {messages.map((m) =>
            m.role === 'user' ? (
              <UserBubble key={m.id} text={m.content} />
            ) : (
              <AssistantBubble key={m.id} msg={m} />
            ),
          )}
        </div>
      </div>
      {error && (
        <div className="border-t border-[var(--lc-danger)]/40 bg-[var(--lc-danger)]/10 px-3 py-1.5 text-[12px] text-[#fecaca]">
          {error}
        </div>
      )}
      <div className="border-t border-[var(--lc-border-subtle)] bg-[var(--lc-surface)] p-2">
        <div className="flex items-end gap-2">
          <textarea
            ref={taRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                if (canSend) void send()
              }
            }}
            placeholder={sessionId ? 'Message the agent… (Enter to send, Shift+Enter for newline)' : 'Start a session first'}
            disabled={!sessionId}
            rows={1}
            className="min-h-[36px] flex-1 resize-none rounded border border-[var(--lc-border-subtle)] bg-[var(--lc-page)] px-2 py-1.5 text-[13px] text-[var(--lc-text)] outline-none placeholder:text-[var(--lc-text-muted)] focus:border-[var(--lc-brand)]"
          />
          <button
            type="button"
            onClick={() => void send()}
            disabled={!canSend}
            className="lc-btn-primary h-[36px] px-4 text-[13px]"
          >
            {streaming ? '…' : 'Send'}
          </button>
        </div>
      </div>
    </div>
  )
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-md bg-[var(--lc-elevated)] px-3 py-2 text-[13px] leading-relaxed text-[var(--lc-text)] whitespace-pre-wrap">
        {text}
      </div>
    </div>
  )
}

function AssistantBubble({ msg }: { msg: Extract<ChatMessage, { role: 'assistant' }> }) {
  return (
    <div className="flex justify-start">
      <div className="w-full max-w-full space-y-2 text-[13px] leading-relaxed text-[var(--lc-text-secondary)]">
        {msg.parts.length === 0 && msg.streaming && (
          <div className="text-[var(--lc-text-muted)]">Thinking…</div>
        )}
        {msg.parts.map((p, i) =>
          p.kind === 'text' ? (
            <div key={i} className="whitespace-pre-wrap text-[var(--lc-text)]">
              {p.text}
            </div>
          ) : (
            <ToolCard key={p.id + i} tool={p} />
          ),
        )}
        {msg.error && (
          <div className="rounded border border-[var(--lc-danger)]/40 bg-[var(--lc-danger)]/10 px-2 py-1 text-[12px] text-[#fecaca]">
            {msg.error}
          </div>
        )}
      </div>
    </div>
  )
}

function ToolCard({ tool }: { tool: ToolEvent }) {
  const [open, setOpen] = useState(false)
  const label = shortForm(tool.name, tool.input)
  const icon = toolIcon(tool.name)
  return (
    <div className="rounded border border-[var(--lc-border-subtle)] bg-[var(--lc-surface)] text-[12px]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[var(--lc-text-secondary)] hover:bg-[var(--lc-row-hover)]"
      >
        <span>{icon}</span>
        <span className="flex-1 truncate">{label}</span>
        {!tool.done && (
          <span className="text-[var(--lc-brand)]">
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--lc-brand)]" />
          </span>
        )}
        {tool.done && tool.error && <span className="text-[var(--lc-danger)]">error</span>}
        <span className="text-[var(--lc-text-muted)]">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="border-t border-[var(--lc-border-subtle)] p-2 font-mono text-[11px] text-[var(--lc-text-muted)]">
          {tool.input && (
            <pre className="m-0 mb-1 whitespace-pre-wrap break-words">
              {JSON.stringify(tool.input, null, 2)}
            </pre>
          )}
          {tool.result && (
            <pre className="m-0 whitespace-pre-wrap break-words text-[var(--lc-text-secondary)]">
              {tool.result.length > 2000 ? tool.result.slice(0, 2000) + '\n…' : tool.result}
            </pre>
          )}
          {tool.error && (
            <pre className="m-0 whitespace-pre-wrap break-words text-[var(--lc-danger)]">{tool.error}</pre>
          )}
        </div>
      )}
    </div>
  )
}
