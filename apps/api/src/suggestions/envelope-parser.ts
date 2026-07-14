import { z } from 'zod';
import { stripCodeFences } from '../planner/plan-parser';

/**
 * Pure parsing/validation for the Suggestion generator's LLM output.
 *
 * This zod schema is an INTERNAL AI CONTRACT, not an API boundary type — the
 * LLM's raw JSON envelope shape is not what the API returns to clients (the
 * API returns persisted `Suggestion` rows from @qratix/shared). It therefore
 * lives here rather than in packages/shared, mirroring how planner/plan-parser.ts
 * keeps plan-parsing internal to the Planner module even though `UiPlan` itself
 * is a shared type.
 */

export const SuggestionCategorySchema = z.enum(['positive', 'negative', 'boundary', 'validation']);
export type SuggestionCategory = z.infer<typeof SuggestionCategorySchema>;

export const SuggestionEnvelopeItemSchema = z
  .object({
    category: SuggestionCategorySchema,
    instruction_text: z.string().min(1),
  })
  .strict();
export type SuggestionEnvelopeItem = z.infer<typeof SuggestionEnvelopeItemSchema>;

export const SuggestionEnvelopeSchema = z.array(SuggestionEnvelopeItemSchema).min(1);

export type ParseResult = { ok: true; items: SuggestionEnvelopeItem[] } | { ok: false; problem: string };

export function parseSuggestionEnvelope(rawOutput: string): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(stripCodeFences(rawOutput));
  } catch (err) {
    return { ok: false, problem: `Output is not valid JSON: ${(err as Error).message}` };
  }

  const parsed = SuggestionEnvelopeSchema.safeParse(json);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    return { ok: false, problem: `Suggestions failed schema validation: ${issues}` };
  }

  return { ok: true, items: parsed.data };
}
