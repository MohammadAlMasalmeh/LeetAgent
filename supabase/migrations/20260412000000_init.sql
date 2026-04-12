-- AgentPrep schema: problems, sessions, submissions + RLS

create extension if not exists "pgcrypto";

create type public.problem_difficulty as enum ('easy', 'medium', 'hard');
create type public.session_status as enum ('active', 'submitted', 'expired');

create table public.problems (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  difficulty public.problem_difficulty not null,
  description text not null,
  repo_name text not null,
  base_commit text not null,
  test_patch text not null,
  test_patch_diff text,
  hints text[] not null default '{}',
  tags text[] not null default '{}',
  source text not null default 'swebench',
  source_notes text,
  verified boolean not null default false,
  swebench_instance_id text unique,
  created_at timestamptz not null default now()
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  problem_id uuid not null references public.problems (id) on delete cascade,
  e2b_sandbox_id text not null,
  ssh_connection text not null,
  status public.session_status not null default 'active',
  started_at timestamptz not null default now(),
  submitted_at timestamptz
);

create index sessions_user_problem_idx on public.sessions (user_id, problem_id);
create index sessions_status_idx on public.sessions (status);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  problem_id uuid not null references public.problems (id) on delete cascade,
  passed boolean not null,
  tests_passed int not null default 0,
  tests_total int not null default 0,
  grader_output text not null,
  time_taken_secs int not null,
  created_at timestamptz not null default now()
);

create index submissions_user_idx on public.submissions (user_id);
create index submissions_problem_idx on public.submissions (problem_id);

-- Aggregate solve stats (SECURITY DEFINER so RLS on submissions does not hide global counts)
create or replace function public.get_problem_stats ()
returns table (
  problem_id uuid,
  attempt_count bigint,
  solve_count bigint
)
language sql
security definer
set search_path = public
as $$
  select s.problem_id,
         count(*)::bigint as attempt_count,
         count(*) filter (where s.passed)::bigint as solve_count
  from public.submissions s
  group by s.problem_id;
$$;

grant execute on function public.get_problem_stats () to anon, authenticated;

alter table public.problems enable row level security;
alter table public.sessions enable row level security;
alter table public.submissions enable row level security;

create policy "problems_select_all"
  on public.problems for select
  to authenticated, anon
  using (true);

create policy "sessions_select_own"
  on public.sessions for select
  to authenticated
  using (auth.uid() = user_id);

create policy "sessions_insert_own"
  on public.sessions for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "sessions_update_own"
  on public.sessions for update
  to authenticated
  using (auth.uid() = user_id);

create policy "submissions_select_own"
  on public.submissions for select
  to authenticated
  using (auth.uid() = user_id);

create policy "submissions_insert_own"
  on public.submissions for insert
  to authenticated
  with check (auth.uid() = user_id);
