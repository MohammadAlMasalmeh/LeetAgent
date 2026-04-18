import Link from 'next/link'

export default function HomePage() {
  return (
    <div className="space-y-20 pb-16">
      {/* Hero */}
      <section className="relative -mx-4 overflow-hidden px-4 pb-16 pt-10 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="pointer-events-none absolute inset-0 lc-hero-grid opacity-40" aria-hidden />
        <div className="relative mx-auto max-w-3xl text-center">
          <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-[var(--lc-border-subtle)] bg-[var(--lc-surface)]/80 px-3 py-1 text-[11px] font-medium text-[var(--lc-text-secondary)] backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--lc-easy)]" />
            Open source · In-browser IDE · Deterministic grading
          </div>
          <h1 className="text-balance text-[34px] font-semibold leading-[1.1] tracking-tight text-[var(--lc-text)] sm:text-[48px]">
            Practice directing an AI agent through a{' '}
            <span className="bg-gradient-to-br from-[var(--lc-brand)] to-[#ffd27a] bg-clip-text text-transparent">
              real broken codebase
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-[15px] leading-relaxed text-[var(--lc-text-secondary)] sm:text-[16px]">
            LeetAgent drops you into an isolated repo on a timer with a built-in IDE and coding agent—code on
            the left, chat with your agent on the right. The sandbox, the tooling, and a deterministic pytest
            grader all run server-side. No SSH, no setup.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Link href="/problems" className="lc-btn-primary no-underline">
              Browse problems
              <span aria-hidden>→</span>
            </Link>
            <Link href="/login" className="lc-btn-secondary no-underline">
              Sign in with GitHub
            </Link>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[12px] text-[var(--lc-text-muted)]">
            <span className="inline-flex items-center gap-2">
              <span className="h-1 w-1 rounded-full bg-[var(--lc-text-muted)]" />
              2,000+ SWE-bench Verified problems
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-1 w-1 rounded-full bg-[var(--lc-text-muted)]" />
              E2B sandboxes
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-1 w-1 rounded-full bg-[var(--lc-text-muted)]" />
              Pytest-graded
            </span>
          </div>
        </div>
      </section>

      {/* Feature cards */}
      <section>
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--lc-text-muted)]">
              How it works
            </h2>
            <p className="mt-1 text-[20px] font-semibold tracking-tight text-[var(--lc-text)]">
              Built for the way interviews actually run today.
            </p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              step: '01',
              title: 'Real repos',
              body: 'Work inside actual open-source projects pinned to a known commit—the way SWE-bench and staff engineers evaluate agent work.',
            },
            {
              step: '02',
              title: 'In-browser IDE',
              body: 'Monaco editor, file tree, and terminal on the left; a Claude-powered agent chat on the right. Cursor-style layout, no local setup.',
            },
            {
              step: '03',
              title: 'Test-only grading',
              body: 'Submit runs pytest with the hidden test patch applied server-side. Pass or fail is transparent and reproducible.',
            },
          ].map((c) => (
            <div key={c.title} className="lc-panel lc-panel-hover group p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-[var(--lc-text-muted)]">{c.step}</span>
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--lc-border)] transition-colors group-hover:bg-[var(--lc-brand)]" />
              </div>
              <h3 className="mt-5 text-[15px] font-semibold text-[var(--lc-text)]">{c.title}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[var(--lc-text-muted)]">{c.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA strip */}
      <section className="lc-panel relative overflow-hidden p-8 sm:p-10">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[var(--lc-brand)] opacity-[0.08] blur-3xl" aria-hidden />
        <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <h2 className="text-[20px] font-semibold tracking-tight text-[var(--lc-text)] sm:text-[22px]">
              Ready to ship a patch against a real issue?
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[var(--lc-text-muted)]">
              Pick a problem, open the IDE, and iterate with your agent. Submit when your tests pass.
            </p>
          </div>
          <Link href="/problems" className="lc-btn-primary no-underline shrink-0">
            Start practicing
            <span aria-hidden>→</span>
          </Link>
        </div>
      </section>
    </div>
  )
}
