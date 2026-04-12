/** Hugging Face datasets server: princeton-nlp/SWE-bench (default split test ≈ 2294 rows). */

export type HfSweBenchRow = {
  repo: string
  instance_id: string
  base_commit: string
  problem_statement: string
  hints_text?: string
  test_patch: string
  FAIL_TO_PASS: string
  PASS_TO_PASS?: string
  version?: string
  environment_setup_commit?: string
}

const HF_ROWS =
  'https://datasets-server.huggingface.co/rows?dataset=princeton-nlp%2FSWE-bench&config=default&split=test'

export async function fetchSweBenchTestPage(offset: number, length: number) {
  const url = `${HF_ROWS}&offset=${offset}&length=${length}`
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`HF datasets error ${res.status}: ${await res.text().then((t) => t.slice(0, 200))}`)
  }
  const j = (await res.json()) as { rows: { row: HfSweBenchRow }[] }
  return j.rows?.map((r) => r.row) ?? []
}

export function parseFailToPass(failToPass: string): string[] {
  try {
    const v = JSON.parse(failToPass || '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function hintsFromRow(hintsText: string | undefined): string[] {
  const t = hintsText?.trim()
  if (!t) return []
  return [t.slice(0, 8000)]
}

export function tagsFromRepo(repo: string): string[] {
  const owner = repo.split('/')[0]?.toLowerCase() ?? ''
  const tags = ['python', 'swebench']
  if (owner) tags.push(owner)
  return tags
}
