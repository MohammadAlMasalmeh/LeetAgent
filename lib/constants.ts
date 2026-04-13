export const SESSION_MS = 30 * 60 * 1000

export const SESSION_MINUTES = SESSION_MS / 60_000

/**
 * Repo checkout path inside E2B sandboxes (see `lib/e2b/session.ts`).
 * Must live under the sandbox user's home — `/repo` at FS root is not writable in the default template.
 */
export const SANDBOX_REPO_DIR = '/home/user/repo'
