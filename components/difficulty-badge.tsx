import type { Difficulty } from '@/lib/types'

const styles: Record<Difficulty, { pill: string; dot: string }> = {
  easy: {
    pill: 'text-[var(--lc-easy)] bg-[rgba(0,184,163,0.10)] ring-[rgba(0,184,163,0.22)]',
    dot: 'bg-[var(--lc-easy)]',
  },
  medium: {
    pill: 'text-[var(--lc-medium)] bg-[rgba(255,192,30,0.10)] ring-[rgba(255,192,30,0.22)]',
    dot: 'bg-[var(--lc-medium)]',
  },
  hard: {
    pill: 'text-[var(--lc-hard)] bg-[rgba(255,55,95,0.10)] ring-[rgba(255,55,95,0.22)]',
    dot: 'bg-[var(--lc-hard)]',
  },
}

function normalizeDifficulty(value: unknown): Difficulty {
  if (value === 'easy' || value === 'medium' || value === 'hard') return value
  return 'medium'
}

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty | string | null | undefined }) {
  const d = normalizeDifficulty(difficulty)
  const s = styles[d]
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize leading-none ring-1 ring-inset ${s.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden />
      {d}
    </span>
  )
}
