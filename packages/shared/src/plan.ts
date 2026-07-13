import { z } from "zod";

/**
 * Plan JSON contract (Section 5 of ai-test-platform-plan.md).
 *
 * INVARIANT (Section 9.4): a plan is EXECUTION ONLY. No title, tags,
 * dependencies, or retries may ever live inside a plan — those belong to
 * the `test_definitions` row in the DB. Every step schema below is `.strict()`
 * so any invented/metadata field is rejected at parse time.
 *
 * `target`/`url`/`value` strings may contain `{{env.*}}` or `{{testKey.var}}`
 * templates (see template.ts) — they are resolved at execution time, never
 * at plan-authoring time.
 */

const StepDescription = z.string().optional();

export const DEFAULT_WAIT_FOR_TIMEOUT_MS = 5_000;

export const NavigateStepSchema = z
  .object({
    action: z.literal("navigate"),
    url: z.string(),
    description: StepDescription,
  })
  .strict();

export const FillStepSchema = z
  .object({
    action: z.literal("fill"),
    selector: z.string(),
    value: z.string(),
    description: StepDescription,
  })
  .strict();

export const ClickStepSchema = z
  .object({
    action: z.literal("click"),
    selector: z.string(),
    description: StepDescription,
  })
  .strict();

export const SelectStepSchema = z
  .object({
    action: z.literal("select"),
    selector: z.string(),
    value: z.string(),
    description: StepDescription,
  })
  .strict();

export const HoverStepSchema = z
  .object({
    action: z.literal("hover"),
    selector: z.string(),
    description: StepDescription,
  })
  .strict();

export const WaitForStepSchema = z
  .object({
    action: z.literal("waitFor"),
    selector: z.string(),
    timeoutMs: z.number().int().positive().default(DEFAULT_WAIT_FOR_TIMEOUT_MS),
    description: StepDescription,
  })
  .strict();

export const AssertVisibleStepSchema = z
  .object({
    action: z.literal("assertVisible"),
    selector: z.string(),
    description: StepDescription,
  })
  .strict();

export const AssertTextStepSchema = z
  .object({
    action: z.literal("assertText"),
    selector: z.string(),
    text: z.string(),
    description: StepDescription,
  })
  .strict();

export const AssertUrlStepSchema = z
  .object({
    action: z.literal("assertUrl"),
    // Substring-or-exact match semantics are the executor's concern; the
    // schema only stores the expected string.
    url: z.string(),
    description: StepDescription,
  })
  .strict();

export const UiStepSchema = z.discriminatedUnion("action", [
  NavigateStepSchema,
  FillStepSchema,
  ClickStepSchema,
  SelectStepSchema,
  HoverStepSchema,
  WaitForStepSchema,
  AssertVisibleStepSchema,
  AssertTextStepSchema,
  AssertUrlStepSchema,
]);
export type UiStep = z.infer<typeof UiStepSchema>;

export const UiActionSchema = z.enum([
  "navigate",
  "fill",
  "click",
  "select",
  "hover",
  "waitFor",
  "assertVisible",
  "assertText",
  "assertUrl",
]);
export type UiAction = z.infer<typeof UiActionSchema>;

export const UiPlanSchema = z
  .object({
    type: z.literal("ui"),
    // May contain {{env.*}} templates, resolved at execution time.
    target: z.string(),
    steps: z.array(UiStepSchema).min(1),
  })
  .strict();
export type UiPlan = z.infer<typeof UiPlanSchema>;

/**
 * Discriminated union on `type`. Only the 'ui' branch exists in Phase 1.
 * Phase 2 adds an ApiPlanSchema branch (action set: request, assertStatus,
 * assertSchema, assertBody, extract) — appending it to the array below is
 * additive and does not break existing imports of PlanSchema/Plan.
 */
export const PlanSchema = z.discriminatedUnion("type", [UiPlanSchema]);
export type Plan = z.infer<typeof PlanSchema>;
