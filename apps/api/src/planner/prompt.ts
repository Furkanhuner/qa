import type { InventoryElement, Locale } from '@qratix/shared';

/**
 * Pure prompt builders for the Planner (Section 3, module 2). Kept free of
 * I/O so the exact prompts are unit-testable.
 *
 * Invariant 1 (Section 9): the AI never invents selectors — the system
 * prompt only offers the inventory's canonical selectors and the correction
 * round re-states the rule when it is violated.
 */

const LOCALE_LANGUAGE: Record<Locale, string> = {
  en: 'English',
  tr: 'Turkish',
};

export function buildSystemPrompt(locale: Locale): string {
  return [
    'You are a senior QA engineer generating a UI test plan as JSON.',
    '',
    'Output rules:',
    '- Respond with ONLY a JSON object — no markdown fences, no commentary.',
    '- Shape: { "type": "ui", "target": string, "steps": [ ... ] }',
    '- Allowed step actions (exact field sets, nothing more):',
    '  { "action": "navigate", "url": string, "description"?: string }',
    '  { "action": "fill", "selector": string, "value": string, "description"?: string }',
    '  { "action": "click", "selector": string, "description"?: string }',
    '  { "action": "select", "selector": string, "value": string, "description"?: string }',
    '  { "action": "hover", "selector": string, "description"?: string }',
    '  { "action": "waitFor", "selector": string, "timeoutMs"?: number, "description"?: string }',
    '  { "action": "assertVisible", "selector": string, "description"?: string }',
    '  { "action": "assertText", "selector": string, "text": string, "description"?: string }',
    '  { "action": "assertUrl", "url": string, "description"?: string }',
    '- CRITICAL: every "selector" value MUST be copied verbatim from the provided element inventory. Never invent, modify, or combine selectors.',
    '- Do NOT include metadata (title, tags, retries, dependencies) — the plan is execution data only.',
    '- The plan should start with a navigate step to the target URL.',
    '- You may reference environment variables as {{env.NAME}} in url/value fields (e.g. {{env.base_url}}).',
    `- Write every "description" in ${LOCALE_LANGUAGE[locale]}.`,
  ].join('\n');
}

export function buildUserPrompt(instruction: string, url: string, elements: InventoryElement[]): string {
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
    'Element inventory (the ONLY selectors you may use):',
    ...inventoryLines,
    '',
    'Test instruction:',
    instruction,
  ].join('\n');
}

export function buildCorrectionPrompt(previousOutput: string, problem: string): string {
  return [
    'Your previous plan was rejected. Problem:',
    problem,
    '',
    'Previous output:',
    previousOutput,
    '',
    'Return the corrected JSON object only — same rules as before (selectors verbatim from the inventory, no metadata, no markdown fences).',
  ].join('\n');
}
