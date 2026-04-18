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
  // Fast path: problem has a pre-built snapshot — boot from it (~2s) instead of
  // re-cloning and reinstalling deps. Built by scripts/prebuild-problem-sandboxes.mjs.
  if (problem.e2b_snapshot_id) {
    const sbx = await Sandbox.create(problem.e2b_snapshot_id, {
      ...e2bOpts(),
      timeoutMs: SESSION_MS,
    })
    return { sandboxId: sbx.sandboxId, sshConnection: buildSshCommand(sbx.sandboxId) }
  }

  // Cold path: no snapshot yet. Do a full provision so the UI still works for
  // problems that haven't been prebuilt.
  const template = sandboxTemplate()
  const sbx = await Sandbox.create(template, {
    ...e2bOpts(),
    timeoutMs: SESSION_MS,
  })

  const sandboxId = sbx.sandboxId
  const sshConnection = buildSshCommand(sandboxId)

  try {
    await coldProvision(sbx, problem)
  } catch (e) {
    await Sandbox.kill(sandboxId, e2bOpts()).catch(() => {})
    throw e
  }

  return { sandboxId, sshConnection }
}

/**
 * Inner provisioning steps shared by the cold path above and by the
 * prebuild script (scripts/prebuild-problem-sandboxes.mjs), which runs these
 * once per problem and then calls Sandbox.createSnapshot().
 */
export async function coldProvision(
  sbx: Sandbox,
  problem: Pick<ProblemRow, 'repo_name' | 'base_commit'>
): Promise<void> {
  const cloneUrl = `https://github.com/${problem.repo_name}.git`
  await runOrThrow(sbx, `git clone ${cloneUrl} ${REPO_DIR}`, undefined, 600_000)
  await runOrThrow(sbx, `git checkout ${problem.base_commit}`, REPO_DIR, 120_000)
  // Pin setuptools<70 in BOTH the outer env and pip's build-isolation env via
  // PIP_CONSTRAINT. Without the constraint file, `pip install -e` spawns a fresh
  // build env with latest setuptools, which removed setuptools.dep_util and
  // breaks older astropy/numpy/scipy setup_package.py files.
  await runOrThrow(
    sbx,
    'python3 -m pip install -U pip wheel && python3 -m pip install "setuptools<70" && printf "setuptools<70\\nwheel\\n" > /tmp/pip-constraints.txt',
    REPO_DIR,
    300_000
  )
  await runOrThrow(
    sbx,
    'PIP_CONSTRAINT=/tmp/pip-constraints.txt python3 -m pip install -e ".[test]" || PIP_CONSTRAINT=/tmp/pip-constraints.txt python3 -m pip install -e ".[tests]" || PIP_CONSTRAINT=/tmp/pip-constraints.txt python3 -m pip install -e .',
    REPO_DIR,
    900_000
  )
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
