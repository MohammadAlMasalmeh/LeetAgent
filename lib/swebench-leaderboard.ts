import fs from 'node:fs'
import path from 'node:path'
import type { Difficulty } from '@/lib/types'

export type LeaderboardStatsFile = {
  generatedAt: string
  source: string
  leaderboardNote?: string
  agentSample: number
  counts: Record<string, number>
}

export function loadLeaderboardStats(): LeaderboardStatsFile | null {
  const p = path.join(process.cwd(), 'data', 'swebench-full-test-resolve-counts.json')
  try {
    const raw = fs.readFileSync(p, 'utf8')
    return JSON.parse(raw) as LeaderboardStatsFile
  } catch {
    return null
  }
}

export function passRateForInstance(
  stats: LeaderboardStatsFile | null,
  instanceId: string
): { resolveCount: number; agentSample: number; passRate: number } {
  const agentSample = stats?.agentSample ?? 0
  const resolveCount = stats?.counts?.[instanceId] ?? 0
  const passRate = agentSample > 0 ? resolveCount / agentSample : 0
  return { resolveCount, agentSample, passRate }
}

/**
 * Fewer agents resolving => harder. Ranks this ingest batch by pass_rate (ascending) and
 * assigns the bottom third `hard`, middle `medium`, top `easy` so duplicate rates still split.
 */
export function assignDifficultyByBatchRanks(passRates: number[]): Difficulty[] {
  const n = passRates.length
  if (n === 0) return []
  if (n === 1) return ['medium']
  const order = passRates.map((rate, idx) => ({ rate, idx })).sort((a, b) => {
    if (a.rate !== b.rate) return a.rate - b.rate
    return a.idx - b.idx
  })
  const out: Difficulty[] = new Array(n)
  const t = n / 3
  for (let pos = 0; pos < n; pos++) {
    const tier: Difficulty = pos < t ? 'hard' : pos < 2 * t ? 'medium' : 'easy'
    out[order[pos]!.idx] = tier
  }
  return out
}
