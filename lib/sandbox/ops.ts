import { Sandbox, CommandExitError } from 'e2b'
import { SANDBOX_REPO_DIR } from '@/lib/constants'

export { SANDBOX_REPO_DIR }

export const MAX_FILE_BYTES = 1024 * 1024 // 1 MiB

function e2bOpts() {
  const apiKey = process.env.E2B_API_KEY
  if (!apiKey) throw new Error('Missing E2B_API_KEY')
  return { apiKey }
}

export async function connectSandbox(sandboxId: string): Promise<Sandbox> {
  return Sandbox.connect(sandboxId, e2bOpts())
}

/**
 * Validate a repo-relative path and return the absolute sandbox path.
 * Disallows absolute paths, parent segments, and empty strings.
 */
export function validateRepoPath(p: unknown): string {
  if (typeof p !== 'string' || p.length === 0) {
    throw new Error("Invalid 'path'")
  }
  if (p.startsWith('/')) {
    throw new Error("Path must be repo-relative (no leading '/')")
  }
  const segments = p.split('/')
  for (const seg of segments) {
    if (seg === '..') {
      throw new Error("Path must not contain '..' segments")
    }
  }
  // Collapse redundant slashes but preserve structure.
  const normalized = segments.filter((s) => s !== '' && s !== '.').join('/')
  if (!normalized) throw new Error("Invalid 'path'")
  return `${SANDBOX_REPO_DIR}/${normalized}`
}

export type ReadResult =
  | { content: string; encoding?: undefined }
  | { content: string; encoding: 'base64' }

export async function readRepoFile(sbx: Sandbox, repoPath: string): Promise<ReadResult> {
  const fullPath = validateRepoPath(repoPath)
  const bytes = await sbx.files.read(fullPath, { format: 'bytes' })
  if (bytes.byteLength > MAX_FILE_BYTES) {
    const err = new Error('File too large') as Error & { status?: number }
    err.status = 413
    throw err
  }
  const buf = Buffer.from(bytes)
  // Detect binary: NUL byte or UTF-8 decode with replacement char.
  const hasNul = buf.includes(0)
  if (!hasNul) {
    const text = buf.toString('utf8')
    // Round-trip check: re-encode and compare lengths to catch invalid UTF-8.
    if (Buffer.byteLength(text, 'utf8') === buf.byteLength) {
      return { content: text }
    }
  }
  return { content: buf.toString('base64'), encoding: 'base64' }
}

export async function writeRepoFile(
  sbx: Sandbox,
  repoPath: string,
  content: string
): Promise<void> {
  const fullPath = validateRepoPath(repoPath)
  if (typeof content !== 'string') throw new Error("Invalid 'content'")
  if (Buffer.byteLength(content, 'utf8') > MAX_FILE_BYTES) {
    const err = new Error('Content too large') as Error & { status?: number }
    err.status = 413
    throw err
  }
  await sbx.files.write(fullPath, content)
}

export async function listRepoFiles(sbx: Sandbox): Promise<string[]> {
  const [tracked, untracked] = await Promise.all([
    runAllowFail(sbx, 'git ls-files', SANDBOX_REPO_DIR, 30_000),
    runAllowFail(sbx, 'git ls-files --others --exclude-standard', SANDBOX_REPO_DIR, 30_000),
  ])
  const set = new Set<string>()
  for (const out of [tracked.stdout, untracked.stdout]) {
    for (const line of out.split('\n')) {
      const trimmed = line.trim()
      if (trimmed) set.add(trimmed)
    }
  }
  const all = Array.from(set).sort()
  return all.length > 5000 ? all.slice(0, 5000) : all
}

export type CommandOutcome = {
  exitCode: number
  stdout: string
  stderr: string
}

async function runAllowFail(
  sbx: Sandbox,
  cmd: string,
  cwd: string,
  timeoutMs: number
): Promise<CommandOutcome> {
  try {
    const r = await sbx.commands.run(cmd, { cwd, timeoutMs })
    return { exitCode: r.exitCode, stdout: r.stdout, stderr: r.stderr }
  } catch (e) {
    if (e instanceof CommandExitError) {
      return { exitCode: e.exitCode, stdout: e.stdout, stderr: e.stderr }
    }
    throw e
  }
}

export async function runInRepo(
  sbx: Sandbox,
  cmd: string,
  cwd?: string,
  timeoutMs = 300_000
): Promise<CommandOutcome> {
  return runAllowFail(sbx, cmd, cwd ?? SANDBOX_REPO_DIR, timeoutMs)
}
