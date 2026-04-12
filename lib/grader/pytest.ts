export type ParsedPytest = {
  testsPassed: number
  testsFailed: number
  testsErrored: number
  testsTotal: number
  passed: boolean
}

/**
 * Best-effort parse of `pytest -q` combined output.
 */
export function parsePytestSummary(
  stdout: string,
  stderr: string,
  exitCode: number
): ParsedPytest {
  const text = `${stdout}\n${stderr}`
  const num = (re: RegExp) => {
    const m = text.match(re)
    return m ? parseInt(m[1]!, 10) : 0
  }
  const testsPassed = num(/(\d+)\s+passed/)
  const testsFailed = num(/(\d+)\s+failed/)
  const testsErrored = num(/(\d+)\s+errors?/)
  let testsTotal = testsPassed + testsFailed + testsErrored
  if (testsTotal === 0 && exitCode !== 0) {
    testsTotal = 1
  }
  return {
    testsPassed,
    testsFailed,
    testsErrored,
    testsTotal,
    passed: exitCode === 0 && testsFailed === 0 && testsErrored === 0,
  }
}
