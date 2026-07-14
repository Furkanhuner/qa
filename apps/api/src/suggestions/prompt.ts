import type { InventoryElement, Locale } from '@qratix/shared';

/**
 * Pure prompt builders for the Suggestion module (Section 3, module 3).
 * Kept free of I/O so the exact prompts are unit-testable, mirroring
 * planner/prompt.ts.
 */

const LOCALE_LANGUAGE: Record<Locale, string> = {
  en: 'English',
  tr: 'Turkish',
};

// ---------------------------------------------------------------------------
// Page-based categorized suggestions (POST /projects/:projectId/suggestions/generate)
// ---------------------------------------------------------------------------

export function buildSystemPrompt(locale: Locale): string {
  return [
    'You are a senior QA engineer proposing test scenario suggestions for a web page.',
    '',
    'Output rules:',
    '- Respond with ONLY a JSON array — no markdown fences, no commentary.',
    '- Each item: { "category": "positive" | "negative" | "boundary" | "validation", "instruction_text": string }',
    '- Produce between 6 and 12 suggestions in total, covering a mix of all four categories.',
    '- "instruction_text" must be a natural-language test instruction a user could run as-is: describe the action and the expected outcome in terms of what is visible on the page (buttons, fields, labels, messages).',
    '- CRITICAL: never mention CSS selectors, DOM structure, or other technical identifiers in "instruction_text" — refer only to visible page concepts.',
    `- Write every "instruction_text" in ${LOCALE_LANGUAGE[locale]}.`,
  ].join('\n');
}

export function buildUserPrompt(url: string, elements: InventoryElement[]): string {
  const inventoryLines = elements.map((el) => {
    const details = [
      el.tag && `tag=${el.tag}`,
      el.role && `role=${el.role}`,
      el.text && `text="${el.text}"`,
      el.placeholder && `placeholder="${el.placeholder}"`,
      !el.visible && 'hidden',
      !el.enabled && 'disabled',
    ]
      .filter(Boolean)
      .join(' ');
    return `- selector: ${el.selector} (${details})`;
  });

  return [
    `Page URL: ${url}`,
    '',
    'Element inventory (context only — do not reference selectors in your output):',
    ...inventoryLines,
    '',
    'Propose 6-12 concrete test scenario suggestions across the positive / negative / boundary / validation categories.',
  ].join('\n');
}

export function buildCorrectionPrompt(previousOutput: string, problem: string): string {
  return [
    'Your previous suggestions were rejected. Problem:',
    problem,
    '',
    'Previous output:',
    previousOutput,
    '',
    'Return the corrected JSON array only — same rules as before (no markdown fences, no selectors or technical identifiers in instruction_text).',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Instruction improver (POST /projects/:projectId/instruction/improve)
// ---------------------------------------------------------------------------

export function buildImproveSystemPrompt(locale: Locale): string {
  return [
    'You are a senior QA engineer who rewrites vague manual test instructions into precise, testable ones.',
    '- Respond with ONLY the rewritten instruction — no markdown, no commentary, no surrounding quotes.',
    '- Keep it a single natural-language instruction a tester could follow directly.',
    '- Make it concrete: name the specific action and the expected, verifiable outcome.',
    `- Write it in ${LOCALE_LANGUAGE[locale]}.`,
  ].join('\n');
}

export function buildImproveUserPrompt(instruction: string): string {
  return `Original instruction:\n${instruction}`;
}
