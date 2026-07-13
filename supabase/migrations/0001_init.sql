-- 0001_init.sql
-- Initial schema for QratixTest (ai-test-platform-plan.md, Section 4).
--
-- Conventions:
--   * every id is `uuid primary key default gen_random_uuid()`
--   * every table has `created_at timestamptz not null default now()`
--     (Section 4's intro states this applies to ALL tables, even though the
--     per-table column lists only spell out domain-specific columns; the
--     run/step-history tables additionally carry their own timeline columns
--     such as started_at/finished_at/captured_at)
--   * RLS is enabled everywhere with NO policies: v1 is single-user and
--     backend-only; the service_role key bypasses RLS entirely, so this
--     simply locks out anon/authenticated access. Policies are added later
--     if real auth is introduced.
--
-- NOTE (discrepancy vs packages/shared/src/entities.ts): the zod row schemas
-- for test_dependencies, test_tags, suite_runs, test_runs, run_steps,
-- manual_run_steps and element_inventories do NOT declare a `created_at`
-- field, even though Section 4's blanket rule requires one on every table.
-- Per instructions this migration follows the spec (adds `created_at` to
-- all of them) rather than mirroring the narrower shared schemas; shared
-- was intentionally left untouched. See implementer report for details.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type test_type as enum ('ui', 'api', 'manual');

create type test_run_status as enum (
  'queued',
  'running',
  'passed',
  'passed_retried',
  'failed',
  'skipped_dependency',
  'skipped_manual'
);

create type suite_run_status as enum ('running', 'passed', 'failed', 'partial');

create type suggestion_source as enum ('page', 'api');

create type suggestion_status as enum ('new', 'converted', 'dismissed');

-- ---------------------------------------------------------------------------
-- projects
-- ---------------------------------------------------------------------------

create table projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  base_url text not null,
  openapi_source text null,
  created_at timestamptz not null default now()
);

alter table projects enable row level security;

-- ---------------------------------------------------------------------------
-- environments
-- ---------------------------------------------------------------------------

create table environments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  name text not null,
  base_url_override text null,
  variables jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index environments_project_id_idx on environments (project_id);

alter table environments enable row level security;

-- ---------------------------------------------------------------------------
-- test_definitions
-- ---------------------------------------------------------------------------

create table test_definitions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  key text not null,
  title text not null,
  type test_type not null,
  instruction text not null,
  plan jsonb null,
  retries int not null default 0 check (retries between 0 and 2),
  manual_steps jsonb null,
  created_at timestamptz not null default now(),
  unique (project_id, key)
);

create index test_definitions_project_id_idx on test_definitions (project_id);

alter table test_definitions enable row level security;

-- ---------------------------------------------------------------------------
-- test_dependencies (self-reference forbidden)
-- ---------------------------------------------------------------------------

create table test_dependencies (
  test_id uuid not null references test_definitions (id) on delete cascade,
  depends_on_test_id uuid not null references test_definitions (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (test_id, depends_on_test_id),
  check (test_id <> depends_on_test_id)
);

create index test_dependencies_depends_on_test_id_idx on test_dependencies (depends_on_test_id);

alter table test_dependencies enable row level security;

-- ---------------------------------------------------------------------------
-- tags
-- ---------------------------------------------------------------------------

create table tags (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  name text not null,
  color text not null,
  created_at timestamptz not null default now(),
  unique (project_id, name)
);

create index tags_project_id_idx on tags (project_id);

alter table tags enable row level security;

-- ---------------------------------------------------------------------------
-- test_tags
-- ---------------------------------------------------------------------------

create table test_tags (
  test_id uuid not null references test_definitions (id) on delete cascade,
  tag_id uuid not null references tags (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (test_id, tag_id)
);

create index test_tags_tag_id_idx on test_tags (tag_id);

alter table test_tags enable row level security;

-- ---------------------------------------------------------------------------
-- suites
-- ---------------------------------------------------------------------------

create table suites (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  name text not null,
  tag_filter jsonb not null default '{}'::jsonb,
  extra_test_ids uuid[] not null default '{}',
  run_mode text not null default 'sequential',
  notify_config jsonb null,
  created_at timestamptz not null default now()
);

create index suites_project_id_idx on suites (project_id);

alter table suites enable row level security;

-- ---------------------------------------------------------------------------
-- suite_runs
-- ---------------------------------------------------------------------------

create table suite_runs (
  id uuid primary key default gen_random_uuid(),
  suite_id uuid not null references suites (id) on delete cascade,
  environment_id uuid not null references environments (id) on delete cascade,
  status suite_run_status not null default 'running',
  passed int not null default 0,
  failed int not null default 0,
  skipped int not null default 0,
  ai_summary text null,
  started_at timestamptz not null default now(),
  finished_at timestamptz null,
  created_at timestamptz not null default now()
);

create index suite_runs_suite_id_idx on suite_runs (suite_id);
create index suite_runs_environment_id_idx on suite_runs (environment_id);

alter table suite_runs enable row level security;

-- ---------------------------------------------------------------------------
-- test_runs
-- ---------------------------------------------------------------------------

create table test_runs (
  id uuid primary key default gen_random_uuid(),
  definition_id uuid not null references test_definitions (id) on delete cascade,
  suite_run_id uuid null references suite_runs (id) on delete set null,
  environment_id uuid not null references environments (id) on delete cascade,
  status test_run_status not null default 'queued',
  duration_ms int null,
  plan_snapshot jsonb null,
  ai_summary text null,
  provider text not null,
  started_at timestamptz null,
  finished_at timestamptz null,
  created_at timestamptz not null default now()
);

create index test_runs_definition_id_idx on test_runs (definition_id);
create index test_runs_suite_run_id_idx on test_runs (suite_run_id);
create index test_runs_environment_id_idx on test_runs (environment_id);

alter table test_runs enable row level security;

-- ---------------------------------------------------------------------------
-- run_steps
-- ---------------------------------------------------------------------------

create table run_steps (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references test_runs (id) on delete cascade,
  index int not null,
  action text not null,
  selector_or_url text not null,
  status text not null,
  error text null,
  duration_ms int not null,
  screenshot_path text null,
  created_at timestamptz not null default now()
);

create index run_steps_run_id_idx on run_steps (run_id);

alter table run_steps enable row level security;

-- ---------------------------------------------------------------------------
-- manual_run_steps
-- ---------------------------------------------------------------------------

create table manual_run_steps (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references test_runs (id) on delete cascade,
  index int not null,
  status text not null,
  note text null,
  attachment_path text null,
  created_at timestamptz not null default now()
);

create index manual_run_steps_run_id_idx on manual_run_steps (run_id);

alter table manual_run_steps enable row level security;

-- ---------------------------------------------------------------------------
-- element_inventories
-- ---------------------------------------------------------------------------

create table element_inventories (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  url text not null,
  elements jsonb not null,
  captured_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index element_inventories_project_id_idx on element_inventories (project_id);

alter table element_inventories enable row level security;

-- ---------------------------------------------------------------------------
-- suggestions
-- ---------------------------------------------------------------------------

create table suggestions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  source suggestion_source not null,
  category text not null,
  instruction_text text not null,
  status suggestion_status not null default 'new',
  created_at timestamptz not null default now()
);

create index suggestions_project_id_idx on suggestions (project_id);

alter table suggestions enable row level security;

-- ---------------------------------------------------------------------------
-- api_keys (Phase 3)
-- ---------------------------------------------------------------------------

create table api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  hashed_key text not null,
  created_at timestamptz not null default now()
);

alter table api_keys enable row level security;

-- ---------------------------------------------------------------------------
-- Storage: private artifacts bucket
-- Paths: runs/{run_id}/step-{n}.png, trace.zip. Served via signed URLs only.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('artifacts', 'artifacts', false)
on conflict (id) do nothing;
