import type { Locale, TestRunStatus } from '@qratix/shared';

/**
 * Pure prompt builders for the Reporter (Section 3, module 7). Kept free of
 * I/O so the exact prompts are unit-testable, same pattern as
 * planner/prompt.ts.
 *
 * Section 2.2: AI output (the run summary) must follow the user's locale.
 */

const LOCALE_LANGUAGE: Record<Locale, string> = {
  en: 'English',
  tr: 'Turkish',
};

/** Minimal, prompt-facing view of a run_step — decoupled from run-engine's RunStepResult (no screenshot buffers here). */
export interface ReporterStep {
  index: number;
  action: string;
  selectorOrUrl: string;
  status: 'passed' | 'failed';
  durationMs: number;
  /** Already masked (Section 5 secret rule) by the time it reaches the reporter. */
  error?: string;
}

export interface ReporterContext {
  title: string;
  instruction: string;
  status: TestRunStatus;
  /** How many whole-plan attempts the run engine used (1 = no retry needed). */
  attempts: number;
  steps: ReporterStep[];
  locale: Locale;
}

export function buildSystemPrompt(locale: Locale): string {
  return [
    'You are a senior QA engineer writing a short, human-readable interpretation of an automated UI test run.',
    '',
    'Output rules:',
    '- Summarize what happened in 2-4 sentences.',
    '- If the final status is a failure, explicitly judge whether this looks like a PRODUCT BUG (the application under test behaved incorrectly) or a TEST ISSUE (a bad selector, timing problem, or a wrong assumption baked into the test plan) — state which one, with brief reasoning.',
    '- Do not just restate the raw step list verbatim; synthesize it into prose a human would read in a run report.',
    '- Respond with plain text only — no markdown formatting, no JSON, no headings, no bullet lists.',
    `- Write the entire response in ${LOCALE_LANGUAGE[locale]}.`,
  ].join('\n');
}

export function buildUserPrompt(ctx: ReporterContext): string {
  const lines: string[] = [
    `Test title: ${ctx.title}`,
    `Test instruction: ${ctx.instruction}`,
    `Final status: ${ctx.status}`,
    `Attempts used: ${ctx.attempts}`,
    '',
    'Executed steps (final attempt only):',
  ];

  for (const step of ctx.steps) {
    const parts = [
      `${step.index}. ${step.action} on ${step.selectorOrUrl}`,
      `status=${step.status}`,
      `duration=${step.durationMs}ms`,
    ];
    if (step.error) {
      parts.push(`error="${step.error}"`);
    }
    lines.push(`- ${parts.join(', ')}`);
  }

  const failingStep = [...ctx.steps].reverse().find((step) => step.status === 'failed');
  if (failingStep) {
    lines.push(
      '',
      `Failing step detail: step ${failingStep.index} (${failingStep.action} on ${failingStep.selectorOrUrl}) failed with: ${
        failingStep.error ?? 'no error message recorded'
      }`,
    );
  }

  return lines.join('\n');
}
