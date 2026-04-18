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

  // ── Python environment setup ─────────────────────────────────────────────
  // SWE-bench repos have several well-known build failure modes on modern hosts:
  //
  // 1. PEP 668 (Debian): system pip refuses installs → use a venv.
  // 2. longintrepr.h removed in Python 3.12: old Cython-generated C fails to
  //    compile. E2B base ships 3.12, so we install Python 3.10 via uv.
  // 3. setuptools.dep_util removed in setuptools ≥ 60: old repos (astropy etc.)
  //    import it at build time. uv build isolation downloads latest setuptools
  //    which lacks it. Fix: pin setuptools<60 + --no-build-isolation.
  // 4. --no-build-isolation means build-time deps must be pre-installed:
  //    Cython (for .pyx compilation), numpy (C headers for extensions).
  // 5. numpy 2.0 (Jun 2024) broke old C API. All SWE-bench repos predate it
  //    so we pin numpy<2 to guarantee ABI compatibility.
  const UV = '/home/user/.local/bin/uv'
  const VENV = '/home/user/venv'
  const PIP = `${UV} pip install --python ${VENV}/bin/python`

  await runOrThrow(sbx, 'curl -LsSf https://astral.sh/uv/install.sh | sh', undefined, 120_000)
  await runOrThrow(sbx, `${UV} python install 3.10`, undefined, 300_000)
  await runOrThrow(sbx, `${UV} venv ${VENV} --python 3.10`, REPO_DIR, 60_000)

  // Pre-install pinned build-time deps into the venv before project install.
  // extension_helpers: used by astropy/specutils setup.py at build time.
  // Cython: .pyx compilation. numpy<2: old C API. setuptools<60: keeps dep_util.
  // configobj, pyyaml: used by astropy setup.py for config parsing.
  await runOrThrow(
    sbx,
    `${PIP} "setuptools<60" wheel Cython "numpy<2" extension_helpers configobj pyyaml`,
    REPO_DIR,
    300_000,
  )

  // Regular (non-editable) install so we use build_wheel, not build_editable.
  // build_editable requires setuptools>=64 but dep_util was removed in
  // setuptools>=68, leaving no valid range for editable+dep_util together.
  // Non-editable install avoids this entirely; pytest still finds tests because
  // we run it from REPO_DIR and the package is installed into the venv.
  await runOrThrow(
    sbx,
    `${PIP} --no-build-isolation ".[test]" || ${PIP} --no-build-isolation ".[tests]" || ${PIP} --no-build-isolation .`,
    REPO_DIR,
    900_000,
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
    `/home/user/venv/bin/python -m pytest ${targets} --tb=short -q --disable-warnings --maxfail=50`
  return runAllowFail(sbx, pytestCmd, REPO_DIR, 600_000)
}

export async function killSandbox(sandboxId: string) {
  await Sandbox.kill(sandboxId, e2bOpts())
}
