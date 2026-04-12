import type { Difficulty } from '@/lib/types'

const styles: Record<Difficulty, string> = {
  easy: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30',
  medium: 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-500/30',
  hard: 'bg-rose-500/15 text-rose-200 ring-1 ring-rose-500/30',
}

function normalizeDifficulty(value: unknown): Difficulty {
  if (value === 'easy' || value === 'medium' || value === 'hard') return value
  return 'medium'
}

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty | string | null | undefined }) {
  const d = normalizeDifficulty(difficulty)
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${styles[d]}`}>
      {d}
    </span>
  )
}
