/**
 * Deterministic executor timeouts (Section 3). These are constants, not
 * per-test configuration — the only per-step configurable timeout is
 * `waitFor`'s own `timeoutMs` field (packages/shared/src/plan.ts).
 */
export const DEFAULT_STEP_TIMEOUT_MS = 10_000;
export const NAVIGATION_TIMEOUT_MS = 30_000;

/** Signed URL lifetime for `GET /runs/:id/steps/:index/screenshot` (Section 4). */
export const SCREENSHOT_SIGNED_URL_TTL_SECONDS = 60 * 60;
