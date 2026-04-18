'use client'

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'

export type TerminalChunk = {
  id: number
  type: 'stdout' | 'stderr' | 'system'
  data: string
}

export type TerminalHandle = {
  append: (type: TerminalChunk['type'], data: string) => void
  clear: () => void
}

type Props = {
  running?: boolean
}

export const TerminalPanel = forwardRef<TerminalHandle, Props>(function TerminalPanel({ running }, ref) {
  const [chunks, setChunks] = useState<TerminalChunk[]>([])
  const nextId = useRef(0)
  const scrollRef = useRef<HTMLDivElement>(null)

  useImperativeHandle(
    ref,
    () => ({
      append: (type, data) => {
        setChunks((prev) => [...prev, { id: nextId.current++, type, data }])
      },
      clear: () => setChunks([]),
    }),
    [],
  )

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [chunks])

  return (
    <div className="flex h-full min-h-0 flex-col border-t border-[var(--lc-border-subtle)] bg-[var(--lc-page)]">
      <div className="flex items-center justify-between border-b border-[var(--lc-border-subtle)] bg-[var(--lc-nav)] px-3 py-1.5 text-[12px]">
        <div className="flex items-center gap-3">
          <span className="font-medium text-[var(--lc-text)]">Output</span>
          <span className="text-[var(--lc-text-muted)]">Problems</span>
          {running && (
            <span className="flex items-center gap-1.5 text-[var(--lc-brand)]">
              <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--lc-brand)]" />
              Running…
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setChunks([])}
          className="rounded border border-[var(--lc-border-subtle)] px-2 py-0.5 text-[11px] text-[var(--lc-text-muted)] hover:border-[var(--lc-text-muted)] hover:text-[var(--lc-text)]"
        >
          Clear
        </button>
      </div>
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-auto px-3 py-2 font-mono text-[12px] leading-[1.5]"
      >
        {chunks.length === 0 ? (
          <div className="text-[var(--lc-text-muted)]">
            No output yet. Run tests or type a command above.
          </div>
        ) : (
          chunks.map((c) => (
            <pre
              key={c.id}
              className={`m-0 whitespace-pre-wrap break-words ${
                c.type === 'stderr'
                  ? 'text-[var(--lc-danger)]'
                  : c.type === 'system'
                    ? 'text-[var(--lc-brand)]'
                    : 'text-[var(--lc-text-secondary)]'
              }`}
            >
              {c.data}
            </pre>
          ))
        )}
      </div>
    </div>
  )
})
