-- Persistent E2B snapshot built once per problem by scripts/prebuild-problem-sandboxes.mjs.
-- When set, provisionProblemSandbox() boots a fresh sandbox from this image (~2s) instead
-- of re-cloning the repo and reinstalling dependencies.
alter table public.problems
  add column if not exists e2b_snapshot_id text;
