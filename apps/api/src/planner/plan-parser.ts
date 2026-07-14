import { UiPlanSchema, type UiPlan } from '@qratix/shared';

/**
 * Pure parsing/validation for LLM plan output — separated from the service
 * so the reject/accept logic is unit-testable without a provider.
 */

export type ParseResult = { ok: true; plan: UiPlan } | { ok: false; problem: string };

/** LLMs love ```json fences even when told not to — tolerate and strip them. */
export function stripCodeFences(text: string): string {
  const trimmed = text.trim();
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(trimmed);
  return match ? match[1] : trimmed;
}

export function parsePlan(rawOutput: string, allowedSelectors: Set<string>): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(stripCodeFences(rawOutput));
  } catch (err) {
    return { ok: false, problem: `Output is not valid JSON: ${(err as Error).message}` };
  }

  const parsed = UiPlanSchema.safeParse(json);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    return { ok: false, problem: `Plan failed schema validation: ${issues}` };
  }

  // Invariant 1: selectors must come from the inventory, verbatim.
  const invented = parsed.data.steps
    .map((step) => ('selector' in step ? step.selector : undefined))
    .filter((selector): selector is string => selector !== undefined)
    .filter((selector) => !allowedSelectors.has(selector));

  if (invented.length > 0) {
    return {
      ok: false,
      problem: `These selectors are not in the element inventory (selectors must be copied verbatim): ${[...new Set(invented)].join(', ')}`,
    };
  }

  return { ok: true, plan: parsed.data };
}
