/**
 * Analyzer tuning constants (Section 3 module 1 / Section 10 SPA risk row).
 *
 * Kept as plain constants (not env-driven) for v1 — if these need to be
 * operator-tunable later, promote them into env.schema.ts.
 */

/** Playwright's initial `page.goto` timeout (bad url / dns / connection). */
export const NAVIGATION_TIMEOUT_MS = 30_000;

/** How long we wait for `networkidle` before falling back to the already-loaded DOM. */
export const NETWORKIDLE_TIMEOUT_MS = 30_000;

/** Hard ceiling so a single analyze request cannot hang the process past ~60s. */
export const OVERALL_REQUEST_BUDGET_MS = 55_000;

/** Delay between each scroll step while triggering lazy-rendered content. */
export const SCROLL_STEP_DELAY_MS = 150;

/** Safety cap on total scroll distance, for pages with (near-)infinite scroll. */
export const MAX_SCROLL_DISTANCE_PX = 20_000;

/** Inventory cap so the Planner's LLM context stays bounded. */
export const MAX_INVENTORY_ELEMENTS = 150;

/** `text` field is capped so a huge text node doesn't bloat the inventory payload. */
export const TEXT_MAX_LENGTH = 80;
