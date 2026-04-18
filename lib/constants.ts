export const SESSION_MS = 30 * 60 * 1000

export const SESSION_MINUTES = SESSION_MS / 60_000

/**
 * Repo checkout path inside E2B sandboxes (see `lib/e2b/session.ts`).
 * Must live under the sandbox user's home — `/repo` at FS root is not writable in the default template.
 */
export const SANDBOX_REPO_DIR = '/home/user/repo'

/** Python venv created during cold provision; use this for pytest / pip in sandbox commands. */
export const SANDBOX_VENV = '/home/user/venv'
export const SANDBOX_PYTHON = `${SANDBOX_VENV}/bin/python`
export const SANDBOX_PIP = `${SANDBOX_VENV}/bin/pip`
