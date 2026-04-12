import Link from 'next/link'

export default function HomePage() {
  return (
    <div className="space-y-16">
      <section className="space-y-6 text-center">
        <p className="text-sm font-medium uppercase tracking-widest text-[var(--accent)]">
          Agentic interview prep
        </p>
        <h1 className="text-balance text-4xl font-semibold tracking-tight md:text-5xl">
          Practice directing an AI agent through a real broken codebase
        </h1>
        <p className="mx-auto max-w-2xl text-pretty text-lg text-[var(--muted)]">
          AgentPrep drops you into an isolated repo on a timer. You bring your own agent (Claude Code,
          Cursor over SSH, and so on). We provide the sandbox and a deterministic pytest grader—no
          hosted LLMs, no black-box judging.
        </p>
        <div className="flex flex-wrap justify-center gap-4">
          <Link
            href="/problems"
            className="rounded-lg bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-white hover:opacity-90"
          >
            Browse problems
          </Link>
          <Link
            href="/login"
            className="rounded-lg border border-[var(--border)] px-6 py-3 text-sm font-semibold text-[var(--fg)] hover:bg-white/5"
          >
            Sign in with GitHub
          </Link>
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-3">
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
          <div
            key={c.title}
            className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm"
          >
            <h2 className="text-lg font-semibold">{c.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{c.body}</p>
          </div>
        ))}
      </section>
    </div>
  )
}
