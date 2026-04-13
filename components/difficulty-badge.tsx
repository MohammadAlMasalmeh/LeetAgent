import type { Difficulty } from '@/lib/types'

const styles: Record<Difficulty, string> = {
  easy: 'text-[var(--lc-easy)]',
  medium: 'text-[var(--lc-medium)]',
  hard: 'text-[var(--lc-hard)]',
}

function normalizeDifficulty(value: unknown): Difficulty {
  if (value === 'easy' || value === 'medium' || value === 'hard') return value
  return 'medium'
}

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty | string | null | undefined }) {
  const d = normalizeDifficulty(difficulty)
  return (
    <span className={`inline-block text-[12px] font-medium capitalize leading-none ${styles[d]}`}>
      {d}
    </span>
  )
}
