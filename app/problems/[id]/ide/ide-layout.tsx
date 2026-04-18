'use client'

import { useState, type ReactNode } from 'react'

type Props = {
  description: ReactNode
  editor: ReactNode
  chat: ReactNode
}

export function IdeLayout({ description, editor, chat }: Props) {
  const [descOpen, setDescOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)

  return (
    <>
      {/* Desktop: 3-column grid */}
      <div className="hidden h-full min-h-0 w-full grid-cols-[minmax(280px,28%)_minmax(0,1fr)_minmax(320px,30%)] lg:grid">
        <section className="flex min-h-0 flex-col border-r border-[var(--lc-border-subtle)]">
          {description}
        </section>
        <section className="flex min-h-0 min-w-0 flex-col">{editor}</section>
        <section className="flex min-h-0 flex-col border-l border-[var(--lc-border-subtle)]">{chat}</section>
      </div>

      {/* Mobile: stacked with drawers */}
      <div className="flex h-full min-h-0 w-full flex-col lg:hidden">
        <div className="flex items-center gap-2 border-b border-[var(--lc-border-subtle)] bg-[var(--lc-nav)] px-2 py-1.5 text-[12px]">
          <button
            type="button"
            onClick={() => setDescOpen((v) => !v)}
            className="rounded border border-[var(--lc-border-subtle)] px-2 py-1 text-[var(--lc-text-secondary)] hover:border-[var(--lc-text-muted)]"
          >
            {descOpen ? 'Hide problem' : 'Show problem'}
          </button>
          <div className="flex-1" />
          <button
            type="button"
            onClick={() => setChatOpen((v) => !v)}
            className="rounded border border-[var(--lc-border-subtle)] px-2 py-1 text-[var(--lc-text-secondary)] hover:border-[var(--lc-text-muted)]"
          >
            {chatOpen ? 'Hide agent' : 'Show agent'}
          </button>
        </div>
        {descOpen && (
          <section className="max-h-[45%] min-h-0 overflow-hidden border-b border-[var(--lc-border-subtle)]">
            {description}
          </section>
        )}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col">{editor}</section>
        {chatOpen && (
          <section className="h-[45%] min-h-0 border-t border-[var(--lc-border-subtle)]">{chat}</section>
        )}
      </div>
    </>
  )
}
