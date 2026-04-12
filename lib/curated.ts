import raw from '@/data/curated-problems.json'

export type CuratedProblemSeed = {
  swebench_instance_id: string
  title: string
  difficulty: 'easy' | 'medium' | 'hard'
  description: string
  repo_name: string
  base_commit: string
  test_patch: string
  test_patch_diff: string
  hints: string[]
  tags: string[]
  source: string
  verified: boolean
  source_notes: string
}

export const CURATED_PROBLEMS = raw as CuratedProblemSeed[]
