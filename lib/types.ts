export type Difficulty = 'easy' | 'medium' | 'hard'
export type SessionStatus = 'active' | 'submitted' | 'expired'

export type ProblemRow = {
  id: string
  title: string
  difficulty: Difficulty
  description: string
  repo_name: string
  base_commit: string
  test_patch: string
  test_patch_diff: string | null
  hints: string[]
  tags: string[]
  source: string
  source_notes: string | null
  verified: boolean
  created_at: string
}

export type SessionRow = {
  id: string
  user_id: string
  problem_id: string
  e2b_sandbox_id: string
  ssh_connection: string
  status: SessionStatus
  started_at: string
  submitted_at: string | null
}

export type SubmissionRow = {
  id: string
  session_id: string
  user_id: string
  problem_id: string
  passed: boolean
  tests_passed: number
  tests_total: number
  grader_output: string
  time_taken_secs: number
  created_at: string
}

export type ProblemStats = {
  problem_id: string
  attempt_count: number
  solve_count: number
}
