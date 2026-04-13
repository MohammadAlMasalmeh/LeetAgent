import Link from 'next/link'
import { SANDBOX_REPO_DIR, SESSION_MINUTES } from '@/lib/constants'

type Props = {
  repoName: string
  baseCommit: string
  signedIn: boolean
}

/**
 * Explains that the issue text is the *spec*, and how SSH / agent / submit work.
 * Always visible on the problem page so users are not stuck on prose-only descriptions.
 */
export function ProblemWorkflowGuide({ repoName, baseCommit, signedIn }: Props) {
  return (
    <div className="lc-panel overflow-hidden">
      <div className="border-b border-[var(--lc-border-subtle)] bg-[var(--lc-nav)] px-4 py-2.5">
        <span className="text-[12px] font-medium text-[var(--lc-text-muted)]">How to solve with your agent</span>
      </div>
      <div className="space-y-4 p-4 text-[13px] leading-relaxed text-[var(--lc-text-secondary)]">
        <p>
          The <span className="text-[var(--lc-text)]">Description</span> below is the original GitHub issue: it
          describes the bug and expected behavior. It is <strong className="text-[var(--lc-text)]">not</strong> a coding
          tutorial—your job is to implement the fix in the sandbox like a normal open-source contribution.
        </p>
        <ol className="list-decimal space-y-2 pl-5 text-[13px] marker:text-[var(--lc-text-muted)]">
          <li>
            {signedIn ? (
              <>
                Click <span className="text-[var(--lc-text)]">Start session</span> in the right column. We clone{' '}
                <code className="rounded bg-[var(--lc-code-bg)] px-1 py-0.5 text-[11px] text-[var(--lc-brand)]">
                  github.com/{repoName}
                </code>{' '}
                at commit{' '}
                <code className="break-all rounded bg-[var(--lc-code-bg)] px-1 py-0.5 text-[11px] text-[var(--lc-text)]">
                  {baseCommit}
                </code>{' '}
                into the sandbox (editable checkout, dev install).
              </>
            ) : (
              <>
                <Link href="/login" className="text-[var(--lc-brand)] no-underline hover:underline">
                  Sign in
                </Link>{' '}
                and start a session. We clone{' '}
                <code className="rounded bg-[var(--lc-code-bg)] px-1 py-0.5 text-[11px] text-[var(--lc-brand)]">
                  github.com/{repoName}
                </code>{' '}
                at{' '}
                <code className="break-all rounded bg-[var(--lc-code-bg)] px-1 py-0.5 text-[11px] text-[var(--lc-text)]">
                  {baseCommit}
                </code>
                .
              </>
            )}
          </li>
          <li>
            Use the <span className="text-[var(--lc-text)]">SSH command</span> from the session panel with{' '}
            <span className="text-[var(--lc-text)]">websocat</span> (see E2B docs). Then use{' '}
            <strong className="text-[var(--lc-text)]">Claude Code</strong>, <strong className="text-[var(--lc-text)]">Cursor Remote-SSH</strong>, or a plain terminal—whatever you already use to drive an agent over SSH.
          </li>
          <li>
            Work inside the repo checkout (path is always{' '}
            <code className="rounded bg-[var(--lc-code-bg)] px-1 py-0.5 text-[11px] text-[var(--lc-brand)]">
              {SANDBOX_REPO_DIR}
            </code>
            ). Reproduce the issue, edit code, run targeted pytest on files you touch.
          </li>
          <li>
            When you are ready, press <span className="text-[var(--lc-text)]">Submit</span> in this tab. Grading applies
            a hidden test patch and runs pytest server-side (you have ~{SESSION_MINUTES} minutes from session start).
          </li>
        </ol>
        <div>
          <p className="mb-2 text-[12px] font-medium text-[var(--lc-text-muted)]">Example commands after SSH</p>
          <pre className="lc-code-block overflow-x-auto p-3 text-[11px] leading-relaxed text-[var(--lc-text-secondary)]">
            {`cd ${SANDBOX_REPO_DIR}
git status
git log -1 --oneline
# optional: narrow pytest using paths / test names from the issue
python -m pytest path/to/test_module.py -q --tb=short --maxfail=5`}
          </pre>
          <p className="mt-2 text-[11px] text-[var(--lc-text-muted)]">
            Swap <code className="text-[10px] text-[var(--lc-text-secondary)]">path/to/test_module.py</code> for files
            mentioned in the issue; submit still runs the full hidden grader targets.
          </p>
        </div>
      </div>
    </div>
  )
}
