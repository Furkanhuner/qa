# QratixTest — AI-Powered Test Management & Automation Platform
## Architecture Plan + Setup + Claude Code Working Protocol (Handoff Document)

> **This document is the single source of truth handed to Claude Code.** Claude Code reads this file and builds the project from scratch. All architectural decisions are final; when in doubt, this document wins.
>
> **Language requirement:** This document is in English for implementation precision. The application UI is **bilingual (Turkish + English)**, and AI-generated content (plans' step descriptions, suggestions, result summaries) must respond in the user's selected language.

---

# SECTION 0 — CLAUDE CODE WORKING PROTOCOL

## 0.1 Model strategy
- **Orchestrator (main session): Claude Fable 5** (select via `claude --model claude-fable-5` or `/model`). Architectural decisions, planning, code review, and integration stay in the orchestrator.
- **Subagents: Sonnet** (`model: sonnet` — resolves to the current Sonnet 4.6). All implementation work is delegated to subagents.

## 0.2 Mandatory working order
1. **Start in Plan Mode** (Shift+Tab, or `claude --permission-mode plan`). Read this document, explore the repo state, produce a detailed implementation plan for Phase 1, and **obtain user approval**. No file writes before approval.
2. After approval, create the subagent files below under `.claude/agents/`.
3. Delegate each vertical slice to the appropriate subagent; the orchestrator integrates results and verifies the **acceptance criteria** (Section 8) at the end of every slice.
4. At each phase transition, run a short Plan Mode round again, get approval, continue.

## 0.3 Subagent definitions (`.claude/agents/`)
Create these three files verbatim:

**`.claude/agents/backend-implementer.md`**
```markdown
---
name: backend-implementer
description: Implements NestJS modules, the Supabase access layer, the Playwright/HTTP executor, and service code. Use for any task that writes backend files.
tools: Read, Write, Edit, Bash, Glob, Grep
model: sonnet
---
You are a senior TypeScript developer implementing the NestJS backend of this repo.
Rules:
- The single source of schemas is packages/shared; NEVER invent your own types/schemas — import from there.
- All Supabase access lives inside apps/api; the service_role key stays only in the backend .env.
- All AI provider calls go through the LLMProvider interface; provider-specific code must not leak into services.
- Write at least one smoke-level unit test (Vitest) per module.
- When done: report the list of changed files + how to verify (exact commands).
```

**`.claude/agents/frontend-implementer.md`**
```markdown
---
name: frontend-implementer
description: Implements Next.js (App Router) pages, components, the SSE live-stream client, and UI state. Use for any task that writes frontend files.
tools: Read, Write, Edit, Bash, Glob, Grep
model: sonnet
---
You are a senior frontend developer implementing the Next.js UI of this repo.
Rules:
- API access goes ONLY to NestJS via NEXT_PUBLIC_API_URL; direct browser access to Supabase is FORBIDDEN.
- Import types from packages/shared.
- Use Tailwind; do not add heavy UI libraries.
- The UI is bilingual (tr/en) via the i18n dictionary described in Section 2.2; never hardcode user-facing strings.
- Handle empty/loading/error states for every page.
- When done: report changed files + manual verification steps.
```

**`.claude/agents/qa-reviewer.md`**
```markdown
---
name: qa-reviewer
description: Code review, schema-consistency audit, guardrail-violation scan, and acceptance-criteria verification. Use after every completed slice; read-only.
tools: Read, Grep, Glob, Bash
model: sonnet
---
You review as a senior QA architect. You do NOT write code; you only report.
Checklist:
1. Any zod schema/type duplication outside packages/shared?
2. Any violation of the invariants in Section 9 (especially: AI must not invent selectors; secrets stay unresolved in snapshots; no direct web→Supabase access)?
3. Are the acceptance criteria (Section 8) for the current phase met?
4. Do `pnpm typecheck` and the tests pass?
Output: itemized findings (critical/major/suggestion) + pass/fail verdict.
```

## 0.4 Delegation pattern
- Orchestrator (Fable 5): defines the slice → gives the relevant implementer a precise task + file scope → has `qa-reviewer` audit the result → returns critical findings to the implementer → integrates when clean and summarizes to the user.
- Never let two agents write to the same files in parallel.

---

# SECTION 1 — VISION & SCOPE

The platform is **target-agnostic**: any website or API can be tested; examples in this document are illustrations only. The user creates a **project** (`base_url`); tests belong to a project, and every test may override its own URL/path/endpoint.

Users write natural-language instructions (Turkish or English):
- **UI:** "Try logging in with invalid credentials and verify that an error message appears."
- **API:** "Generate CRUD and negative tests for /booking based on this OpenAPI spec."

Flow: analyze → AI plan generation → **user approval (always)** → deterministic execution → AI-interpreted report.

Management layer: manual test cases, tag-based organization (NO folders), suites, dependencies, environments, trend reports, notifications.

---

# SECTION 2 — TECHNOLOGY DECISIONS (FINAL)

| Layer | Choice | Notes |
|---|---|---|
| Frontend | Next.js 14+ App Router, TypeScript, Tailwind | Port **3000** |
| Backend | NestJS 10+, TypeScript | Port **3001**; CORS origin: `http://localhost:3000` |
| UI test engine | Playwright (chromium) | Headless by default; optional `headed` flag |
| API test engine | fetch + zod validation | No custom DSL |
| AI | `LLMProvider` interface — default **ClaudeProvider**, optional **OllamaProvider** | In-product model via env: `LLM_MODEL` (default `claude-sonnet-4-6`) |
| DB/Storage | Supabase (cloud project; migrations via Supabase CLI) | Accessed ONLY from the backend with the `service_role` key |
| Jobs | **In-process queue** (p-queue, concurrency 1) + Nest EventEmitter → SSE | No Redis/BullMQ in v1 (future note) |
| Code tests | Vitest | shared + api |
| Monorepo | pnpm workspaces | No Turbo; root scripts via `concurrently` |

## 2.1 Monorepo layout
```
qratix-test/
├─ apps/
│  ├─ web/    (Next.js)
│  └─ api/    (NestJS)
├─ packages/
│  └─ shared/ (zod schemas + types; PURE TS source, never built)
├─ supabase/
│  └─ migrations/ (SQL)
├─ .claude/agents/ (Section 0.3)
├─ CLAUDE.md (links to this file + summarizes the invariants)
└─ package.json (root scripts)
```
- `packages/shared` is **consumed as source**: web via `next.config.js → transpilePackages: ['@qratix/shared']`; api via `tsconfig paths` + `tsconfig-paths` at runtime. No separate build step → build-order failures are impossible.
- Root scripts: `pnpm dev` (api + web together), `pnpm typecheck`, `pnpm test`.

## 2.2 Internationalization (tr/en)
- Lightweight dictionary-based i18n (e.g., `next-intl` or a simple typed dictionary module in `apps/web`); locales `tr` and `en`; locale switcher in the header; default `en`.
- No user-facing string is hardcoded in components.
- The backend passes the user's locale to the LLM so AI-generated content (step descriptions, suggestions, summaries) is produced in that language. Locale travels as a `locale` field on relevant API requests.

---

# SECTION 3 — ARCHITECTURE MODULES (NestJS)

1. **AnalyzerModule** — UI: opens the page with Playwright and extracts an interactive element inventory (id, name, role, placeholder, text, visible, enabled); for SPAs use `networkidle` + scroll-based collection. API: OpenAPI parsing (`openapi_source`: a URL OR pasted raw JSON/YAML).
2. **PlannerModule** — instruction + inventory/spec → zod-validated plan. On zod failure → one correction round → still failing → error to the user. **The AI must not invent selectors/endpoints; it may only choose from the inventory/spec.**
3. **SuggestionModule** — page-based categorized suggestions (positive/negative/boundary/validation) → click → instruction field is filled; API-based per-endpoint scenarios; instruction improver for vague instructions.
4. **ExecutorModule** — async job (in-process queue); steps streamed live via SSE (`GET /runs/:id/stream`). UI actions: navigate, fill, click, select, hover, waitFor, assertVisible, assertText, assertUrl. API actions: request, assertStatus, assertSchema, assertBody (JSONPath), extract. Per step: status, duration, error, screenshot (UI) / request-response dump (API). Retry: per-test `retries 0-2`; a test that passes on retry is marked `passed_retried`.
5. **SuiteModule** — see Section 6.
6. **HealerModule** (Phase 3) — selector failure → fresh inventory → AI-scored candidate → approved/automatic retry.
7. **ReporterModule** — test-level AI interpretation (distinguishing product bug vs test issue); suite-level summary + common root-cause analysis; trends (Phase 3).
8. **NotifierModule** (Phase 3) — webhook (n8n-friendly) + email; always / on-failure-only.
9. **PublicApiModule** (Phase 3) — API-key-protected `POST /api/v1/suites/:id/run` + status polling (CI triggering).

---

# SECTION 4 — DATA MODEL (Supabase / SQL migrations)

> Migrations live under `supabase/migrations/`; Claude Code translates the schema below into SQL. All ids are `uuid default gen_random_uuid()`; every table has `created_at timestamptz default now()`.

| Table | Columns |
|---|---|
| `projects` | id, name text, base_url text, openapi_source text null |
| `environments` | id, project_id fk, name text, base_url_override text null, variables jsonb (value objects `{value, secret:boolean}`) |
| `test_definitions` | id, project_id fk, **key text (slug, unique per project)**, title text, type enum('ui','api','manual'), instruction text, plan jsonb null (null for manual), retries int default 0, manual_steps jsonb null |
| `test_dependencies` | test_id fk, depends_on_test_id fk (PK: both; self-reference forbidden) |
| `tags` | id, project_id fk, name text, color text |
| `test_tags` | test_id fk, tag_id fk (PK: both) |
| `suites` | id, project_id fk, name text, tag_filter jsonb, extra_test_ids uuid[] default '{}', run_mode text default 'sequential', notify_config jsonb null |
| `suite_runs` | id, suite_id fk, environment_id fk, status enum('running','passed','failed','partial'), passed int, failed int, skipped int, ai_summary text null, started_at, finished_at |
| `test_runs` | id, definition_id fk, suite_run_id fk null, environment_id fk, status enum('queued','running','passed','passed_retried','failed','skipped_dependency','skipped_manual'), duration_ms int, **plan_snapshot jsonb (TEMPLATE — secrets unresolved)**, ai_summary text null, provider text, started_at, finished_at |
| `run_steps` | id, run_id fk, index int, action text, selector_or_url text, status text, error text null, duration_ms int, screenshot_path text null |
| `manual_run_steps` | id, run_id fk, index int, status text, note text null, attachment_path text null |
| `element_inventories` | id, project_id fk, url text, elements jsonb, captured_at |
| `suggestions` | id, project_id fk, source enum('page','api'), category text, instruction_text text, status enum('new','converted','dismissed') |
| `api_keys` (Phase 3) | id, name, hashed_key |

**Storage:** an `artifacts` bucket is created in the first migration (private). Paths: `runs/{run_id}/step-{n}.png`, `trace.zip`. Images are served to the frontend via **signed URLs generated by NestJS**. Retention: last 30 runs (env-configurable) + optional fail-only screenshots.

**RLS:** v1 is single-user with backend-only access (service_role bypasses RLS) → **enable** RLS on all tables but write no policies (this locks out external access). Policies are added later if auth is introduced.

---

# SECTION 5 — PLAN JSON CONTRACT & VARIABLES

**A plan is execution only.** Tags, dependencies, retries, and title live in the DB and are NEVER duplicated inside the plan.

```json
{
  "type": "ui",
  "target": "{{env.base_url}}/login",
  "steps": [
    { "action": "navigate", "url": "{{env.base_url}}/login" },
    { "action": "fill", "selector": "#user-name", "value": "invalid_user", "description": "Enter an invalid username" },
    { "action": "fill", "selector": "#password", "value": "invalid_password" },
    { "action": "click", "selector": "#login-button" },
    { "action": "assertVisible", "selector": "[data-test='error']" }
  ]
}
```

```json
{
  "type": "api",
  "steps": [
    { "action": "request", "method": "POST", "url": "{{env.base_url}}/auth",
      "body": { "username": "{{env.AUTH_USER}}", "password": "{{env.AUTH_PASS}}" },
      "extract": { "token": "$.token" } },
    { "action": "assertStatus", "expected": 200 },
    { "action": "request", "method": "GET", "url": "{{env.base_url}}/booking",
      "headers": { "Cookie": "token={{auth-login.token}}" } },
    { "action": "assertSchema", "schemaRef": "inline", "schema": { "...": "JSON Schema derived by the AI from the spec → converted to zod" } }
  ]
}
```

**Variable resolution (runtime, one direction):**
1. `{{env.X}}` → the selected environment's `variables` + `base_url`.
2. `{{<testKey>.<var>}}` → within a suite-run context, the `extract` output of the test whose `key` equals `<testKey>` (e.g., token of the test with key `auth-login`: `{{auth-login.token}}`). If no dependency is declared on that test, the reference is a **validation error** — the run is rejected before it starts.
3. A variable extracted within the same test can be used in later steps by its short name (`{{token}}`).

**Secret rule:** `plan_snapshot` and logs store templates; resolved secrets are never written to any persistent record; they are masked as `***` in the SSE stream and reports.

---

# SECTION 6 — SUITES, DEPENDENCIES & RUN SEMANTICS

- **Tags are the single organization mechanism.** A suite = a saved tag filter + (optionally) hand-picked tests.
- **Suite run:** pick an environment → collect the automated tests in scope → **manual tests are marked `skipped_manual`** (never executed; manual execution has its own screen) → the dependency graph is **topologically sorted** → sequential execution.
- **Cycle detection:** warn when saving a dependency; when starting a run, if a cycle exists the run is **rejected** (showing which tests form the cycle).
- **Skip-on-fail:** if a depended-on test fails → its dependents become `skipped_dependency`.
- **Scope rule:** if a test depends on a test outside the suite's scope, the run planner **auto-includes it** and marks it in the UI as "included due to dependency".
- **Flaky definition (concrete):** for the same definition + same environment, if the last 10 runs contain both pass and fail, OR the `passed_retried` ratio is ≥ 30%, the test gets a `flaky` badge.
- Design principle: independence is the default; when adding a dependency the UI shows a "keep tests independent when possible" advisory.

---

# SECTION 7 — SETUP STEPS (Claude Code executes these)

## 7.1 Prerequisites (on the user's machine)
- Node.js ≥ 20, pnpm ≥ 9 (`npm i -g pnpm`)
- A Supabase account + a new project (cloud, free tier is enough) — ask the user for the **Project URL** and the **service_role key**
- Supabase CLI (`npm i -g supabase`) — for pushing migrations
- `ANTHROPIC_API_KEY`
- (Optional) Ollama installed + `ollama pull qwen2.5-coder` (only if offline mode will be tried)
- Windows note: write commands PowerShell-compatible; Playwright is supported on Windows.

## 7.2 Bootstrap order
```bash
# 1) Skeleton
pnpm init && git init
mkdir -p apps packages supabase/migrations .claude/agents
# apps/web: create-next-app (ts, tailwind, app router, no src dir)
# apps/api: nest new (pnpm)
# packages/shared: package.json (@qratix/shared) + src/index.ts

# 2) Dependencies
pnpm --filter api add @nestjs/event-emitter playwright zod p-queue @supabase/supabase-js @anthropic-ai/sdk jsonpath-plus
pnpm --filter api add -D vitest tsconfig-paths
pnpm --filter web add zod next-intl
pnpm --filter shared add zod

# 3) Playwright browser
pnpm --filter api exec playwright install chromium

# 4) Supabase
supabase link --project-ref <REF>
# generate migration files from Section 4 →
supabase db push

# 5) Env files (7.3) → fill in

# 6) Run
pnpm dev   # root script: concurrently api(3001) + web(3000)
```

## 7.3 Environment variables (exhaustive list)
**`apps/api/.env`**
| Variable | Required | Description |
|---|---|---|
| `PORT` | ✔ | 3001 |
| `WEB_ORIGIN` | ✔ | http://localhost:3000 (CORS) |
| `SUPABASE_URL` | ✔ | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | ✔ | Backend ONLY; must never leak to the web app |
| `ANTHROPIC_API_KEY` | ✔ | ClaudeProvider |
| `LLM_PROVIDER` | ✔ | `claude` \| `ollama` (default claude) |
| `LLM_MODEL` |  | default `claude-sonnet-4-6` |
| `OLLAMA_BASE_URL` |  | http://localhost:11434 |
| `ARTIFACT_RETENTION_RUNS` |  | default 30 |
| `SCREENSHOT_MODE` |  | `all` \| `fail-only` (default all) |

**`apps/web/.env.local`**
| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | ✔ | http://localhost:3001 |

> There is NO Supabase key on the web side — deliberate decision (Section 9, rule 5).

## 7.4 Setup verification checklist (all must pass)
1. `pnpm typecheck` is clean.
2. `GET http://localhost:3001/health` → `{status:'ok', db:'ok'}` (with a real Supabase query).
3. The web app opens; a project can be created; a `default` environment is auto-created with it.
4. End-to-end smoke: with `https://www.saucedemo.com/` → analyze → plan → approve → run → the report shows 5 steps + screenshots.
5. An env variable marked secret appears as `***` in the report; `test_runs.plan_snapshot` still contains the unresolved template.
6. Switching the locale to `tr` changes the UI language, and a newly generated plan's step descriptions come back in Turkish.

---

# SECTION 8 — PHASE PLAN & ACCEPTANCE CRITERIA

### Phase 1 — MVP (vertical slice)
Scope: monorepo skeleton, shared schemas, project + environment CRUD, Analyzer (UI), Planner (Claude), plan-approval screen + **step editor (edit/delete/reorder)**, Executor (UI + screenshots + SSE), Reporter (test-level AI interpretation), tag system, page-based suggestions, history + re-run + snapshots, dashboard, i18n (tr/en).
**Acceptance:** the checklist in 7.4 + clicking a suggestion converts it into an instruction/plan + filtering by tag works.

### Phase 2 — API + Suites + Management
Scope: OpenAPI import, API action set (extract/variables), API scenario suggestions, suites (tag filter, sequential run, suite_runs, suite-level AI summary), **dependencies (topological sort, cycle rejection, skip-on-fail, `{{testKey.var}}` transfer, auto-inclusion of out-of-scope dependencies)**, manual tests + manual execution screen + "automate this" bridge, retry policy, instruction template library, derive-from-test (variants).
**Acceptance:** a two-test dependent suite (auth → booking) runs; when auth fails, booking becomes `skipped_dependency`; token transfer works; a manual test in a suite is `skipped_manual`.

### Phase 3 — Senior QA + Platformization
Scope: Healer, flaky badge, Playwright trace on failure, trend reports, Notifier (webhook/email), PublicApi (API key + CI trigger), OllamaProvider, parallel suites, coverage view, storageState (sites requiring login).
**Acceptance:** a test with a broken selector passes via a healer suggestion; the webhook lands in n8n; `POST /api/v1/suites/:id/run` starts a run with an API key.

### Deliberately out of scope
Multi-user/roles, milestones/requirement traceability, video on every run, custom assertion DSL, PDF export, AI running plans without approval, Jira integration (webhook bridge suffices), cron scheduling (externally via PublicApi + n8n).

---

# SECTION 9 — INVARIANTS (Guardrails)

1. **The AI never invents selectors/endpoints** — it only chooses from the inventory/spec.
2. **Plan = data, execution = deterministic code.** No LLM calls during execution (except Healer, which only produces suggestions).
3. **zod at every boundary; the single source of schemas is `packages/shared`.** Schema/type duplication elsewhere is forbidden.
4. **No metadata in plan JSON** (tags/dependencies/retries/title live in the DB).
5. **No direct web→Supabase access;** service_role only in the backend; artifacts via signed URLs.
6. **Secrets are never persisted resolved;** snapshots are templates; logs/SSE/reports mask them.
7. **Approval gate:** a plan is always shown and editable before execution.
8. **Independence is the default;** dependencies are a deliberate choice and the UI advises against overuse.
9. **Tags are the only organization mechanism;** no folder concept is ever added.
10. **v1 job infrastructure is in-process;** Redis/BullMQ is only discussed at the parallel-execution phase.
11. **All user-facing strings go through i18n (tr/en);** AI outputs follow the user's locale.

# SECTION 10 — RISKS

| Risk | Mitigation |
|---|---|
| Ollama produces low-quality JSON | zod + retry loop; UI suggests "switch to Claude" |
| Incomplete inventory on SPAs | networkidle + scroll collection; iframes Phase 2+ |
| API server restart leaves runs half-finished | On startup, runs stuck in `running` are marked `failed (interrupted)` |
| Cascading failures via dependencies | skip-on-fail + root-cause emphasis in the suite summary |
| Storage bloat | 30-run retention + fail-only screenshot mode |
| CAPTCHA / mandatory login | Out of scope for v1; Phase 3 storageState |

---

*This document lives at the repo root; `CLAUDE.md` links to it and summarizes the invariants in Section 9.*
