# QratixTest

**Single source of truth:** [`ai-test-platform-plan.md`](./ai-test-platform-plan.md) — read it before making architectural decisions. When in doubt, that document wins.

## Working protocol
- Orchestrator: Fable 5 (main session). Implementation: Sonnet subagents (`.claude/agents/`).
- Delegate slices to `backend-implementer` / `frontend-implementer`; audit with `qa-reviewer` after every slice.
- Never let two agents write to the same files in parallel.

## Stack
- `apps/web`: Next.js App Router + Tailwind (port 3000) · `apps/api`: NestJS (port 3001) · `packages/shared`: zod schemas, pure TS source (never built) · `supabase/migrations`: SQL.
- Root scripts: `pnpm dev` (api + web), `pnpm typecheck`, `pnpm test`.

## Invariants (summary of Section 9 — full text in the plan doc)
1. The AI never invents selectors/endpoints — it only chooses from the inventory/spec.
2. Plan = data, execution = deterministic code. No LLM calls during execution (Healer only suggests).
3. zod at every boundary; the single source of schemas is `packages/shared`. No duplication elsewhere.
4. No metadata in plan JSON (tags/dependencies/retries/title live in the DB).
5. No direct web→Supabase access; service_role key only in the backend; artifacts via signed URLs.
6. Secrets are never persisted resolved; snapshots store templates; logs/SSE/reports mask them as `***`.
7. Approval gate: a plan is always shown and editable before execution.
8. Independence is the default; dependencies are a deliberate choice.
9. Tags are the only organization mechanism; no folders, ever.
10. v1 jobs are in-process (p-queue); no Redis/BullMQ.
11. All user-facing strings go through i18n (tr/en); AI output follows the user's locale.
