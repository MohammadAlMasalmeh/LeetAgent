import Link from 'next/link'

export default function HomePage() {
  return (
    <div className="space-y-14">
      <section className="border-b border-[var(--lc-border-subtle)] pb-14">
        <div className="max-w-3xl">
          <h1 className="text-balance text-[32px] font-semibold leading-tight tracking-tight text-[var(--lc-text)] sm:text-[38px]">
            Practice directing an AI agent through a real broken codebase
          </h1>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-[var(--lc-text-secondary)]">
            AgentPrep drops you into an isolated repo on a timer. You bring your own agent (Claude Code,
            Cursor over SSH, and so on). We provide the sandbox and a deterministic pytest grader—no hosted
            LLMs, no black-box judging.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/problems" className="lc-btn-primary no-underline">
              Problems
            </Link>
            <Link href="/login" className="lc-btn-secondary no-underline">
              Sign in with GitHub
            </Link>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          {
            title: 'Real repos',
            body: 'Work inside actual open-source projects pinned to a known commit, the way interviews are run today.',
          },
          {
            title: 'BYO agent',
            body: 'SSH into an E2B sandbox from your tool of choice. Your keys, your workflow, no synthetic chat UI.',
          },
          {
            title: 'Test-only grading',
            body: 'Submit runs pytest with the hidden test patch applied server-side. Pass or fail is transparent.',
          },
        ].map((c) => (
          <div key={c.title} className="lc-panel p-5">
            <h2 className="text-[15px] font-semibold text-[var(--lc-text)]">{c.title}</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[var(--lc-text-muted)]">{c.body}</p>
          </div>
        ))}
      </section>
    </div>
  )
}
