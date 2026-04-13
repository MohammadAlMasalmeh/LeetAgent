import { Sandbox, CommandExitError } from 'e2b'
import { SANDBOX_REPO_DIR, SESSION_MS } from '@/lib/constants'
import { buildSshCommand } from '@/lib/e2b/ssh'
import type { ProblemRow } from '@/lib/types'

const REPO_DIR = SANDBOX_REPO_DIR

function e2bOpts() {
  const apiKey = process.env.E2B_API_KEY
  if (!apiKey) {
    throw new Error('Missing E2B_API_KEY')
  }
  return { apiKey }
}

function sandboxTemplate(): string {
  return process.env.E2B_SANDBOX_TEMPLATE?.trim() || 'base'
}

async function runOrThrow(sbx: Sandbox, cmd: string, cwd?: string, timeoutMs = 600_000) {
  try {
    return await sbx.commands.run(cmd, { cwd, timeoutMs })
  } catch (e) {
    if (e instanceof CommandExitError) {
      throw new Error(
        `Command failed (exit ${e.exitCode}): ${cmd}\n--- stderr ---\n${e.stderr}\n--- stdout ---\n${e.stdout}`
      )
    }
    throw e
  }
}

export type ProvisionResult = {
  sandboxId: string
  sshConnection: string
}

/**
 * Clone repo at base commit and install. Test patch diff is NOT applied here
 * so grading-only tests stay out of the workspace until submit.
 */
export async function provisionProblemSandbox(problem: ProblemRow): Promise<ProvisionResult> {
  const template = sandboxTemplate()
  const sbx = await Sandbox.create(template, {
    ...e2bOpts(),
    timeoutMs: SESSION_MS,
  })

  const sandboxId = sbx.sandboxId
  const sshConnection = buildSshCommand(sandboxId)

  try {
    const cloneUrl = `https://github.com/${problem.repo_name}.git`
    await runOrThrow(sbx, `git clone ${cloneUrl} ${REPO_DIR}`, undefined, 600_000)
    await runOrThrow(sbx, `git checkout ${problem.base_commit}`, REPO_DIR, 120_000)
    await runOrThrow(sbx, 'python3 -m pip install -U pip setuptools wheel', REPO_DIR, 300_000)
    await runOrThrow(
      sbx,
      'python3 -m pip install -e ".[test]" || python3 -m pip install -e ".[tests]" || python3 -m pip install -e .',
      REPO_DIR,
      600_000
    )
  } catch (e) {
    await Sandbox.kill(sandboxId, e2bOpts()).catch(() => {})
    throw e
  }

  return { sandboxId, sshConnection }
}

export type GradeOutcome = {
  exitCode: number
  stdout: string
  stderr: string
}

async function runAllowFail(sbx: Sandbox, cmd: string, cwd?: string, timeoutMs = 600_000) {
  try {
    return await sbx.commands.run(cmd, { cwd, timeoutMs })
  } catch (e) {
    if (e instanceof CommandExitError) {
      return { exitCode: e.exitCode, stdout: e.stdout, stderr: e.stderr }
    }
    throw e
  }
}

export async function gradeInSandbox(
  sandboxId: string,
  problem: Pick<ProblemRow, 'test_patch' | 'test_patch_diff'>
): Promise<GradeOutcome> {
  const sbx = await Sandbox.connect(sandboxId, e2bOpts())
  const patchPath = '/tmp/agentprep-test.patch'
  if (problem.test_patch_diff?.trim()) {
    await sbx.files.write(patchPath, problem.test_patch_diff)
    const apply = await runAllowFail(
      sbx,
      `git apply --whitespace=nowarn ${patchPath} || git apply --reject ${patchPath}`,
      REPO_DIR,
      120_000
    )
    if (apply.exitCode !== 0) {
      return {
        exitCode: apply.exitCode,
        stdout: apply.stdout,
        stderr: `git apply failed:\n${apply.stderr}\n${apply.stdout}`,
      }
    }
  }

  const targets = problem.test_patch.trim()
  const pytestCmd =
    `python3 -m pytest ${targets} --tb=short -q --disable-warnings --maxfail=50`
  return runAllowFail(sbx, pytestCmd, REPO_DIR, 600_000)
}

export async function killSandbox(sandboxId: string) {
  await Sandbox.kill(sandboxId, e2bOpts())
}
