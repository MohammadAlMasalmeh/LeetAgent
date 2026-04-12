-- Leaderboard-derived difficulty signals (see scripts/build-instance-resolve-counts.mjs)

alter table public.problems
  add column if not exists leaderboard_resolve_count int not null default 0;

alter table public.problems
  add column if not exists leaderboard_agent_sample int not null default 0;

alter table public.problems
  add column if not exists leaderboard_pass_rate real not null default 0;

comment on column public.problems.leaderboard_resolve_count is
  'Number of leaderboard submissions (from swebench.com / SWE-bench experiments) that fully resolved this instance.';

comment on column public.problems.leaderboard_agent_sample is
  'How many submissions were included when computing resolve counts.';

comment on column public.problems.leaderboard_pass_rate is
  'leaderboard_resolve_count / leaderboard_agent_sample (0 if sample is 0).';
