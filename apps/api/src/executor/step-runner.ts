import type { UiStep } from '@qratix/shared';
import { DEFAULT_STEP_TIMEOUT_MS, NAVIGATION_TIMEOUT_MS } from './constants';

/**
 * Deterministic step-execution surface (Section 9 invariant 2: zero LLM
 * calls anywhere in this module). Abstracted behind an interface so the
 * dispatcher below (executeStep) is unit-testable without a real browser —
 * the Playwright-backed implementation lives in playwright-step-runner.ts.
 */
export interface StepRunner {
  navigate(url: string, timeoutMs: number): Promise<void>;
  fill(selector: string, value: string, timeoutMs: number): Promise<void>;
  click(selector: string, timeoutMs: number): Promise<void>;
  select(selector: string, value: string, timeoutMs: number): Promise<void>;
  hover(selector: string, timeoutMs: number): Promise<void>;
  waitFor(selector: string, timeoutMs: number): Promise<void>;
  /** Throws if the element is not visible within timeoutMs. */
  assertVisible(selector: string, timeoutMs: number): Promise<void>;
  /** Throws if the element's text does not include expectedText. */
  assertText(selector: string, expectedText: string, timeoutMs: number): Promise<void>;
  /** Throws if the current page URL does not include expectedUrl (substring match). */
  assertUrl(expectedUrl: string): Promise<void>;
  screenshot(): Promise<Buffer>;
}

/** One browser session (one attempt of one run) plus how to tear it down. */
export interface RunSession {
  runner: StepRunner;
  close(): Promise<void>;
}

export interface RunSessionFactory {
  create(): Promise<RunSession>;
}

export interface StepExecutionResult {
  status: 'passed' | 'failed';
  /** Unmasked — callers must mask before persisting/streaming (invariant 6). */
  error?: string;
  durationMs: number;
}

/** The display value stored in run_steps.selector_or_url / SSE step_started. */
export function selectorOrUrlOf(step: UiStep): string {
  switch (step.action) {
    case 'navigate':
    case 'assertUrl':
      return step.url;
    default:
      return step.selector;
  }
}

/**
 * Deterministic dispatcher: `step` must already have its `{{...}}`
 * references resolved (see variable-resolution.ts) — this function does no
 * template resolution itself. Every action either resolves or rejects;
 * rejections are caught here and turned into a `failed` result rather than
 * propagating, so the caller never needs a try/catch per step.
 */
export async function executeStep(runner: StepRunner, step: UiStep): Promise<StepExecutionResult> {
  const start = Date.now();
  try {
    switch (step.action) {
      case 'navigate':
        await runner.navigate(step.url, NAVIGATION_TIMEOUT_MS);
        break;
      case 'fill':
        await runner.fill(step.selector, step.value, DEFAULT_STEP_TIMEOUT_MS);
        break;
      case 'click':
        await runner.click(step.selector, DEFAULT_STEP_TIMEOUT_MS);
        break;
      case 'select':
        await runner.select(step.selector, step.value, DEFAULT_STEP_TIMEOUT_MS);
        break;
      case 'hover':
        await runner.hover(step.selector, DEFAULT_STEP_TIMEOUT_MS);
        break;
      case 'waitFor':
        await runner.waitFor(step.selector, step.timeoutMs);
        break;
      case 'assertVisible':
        await runner.assertVisible(step.selector, DEFAULT_STEP_TIMEOUT_MS);
        break;
      case 'assertText':
        await runner.assertText(step.selector, step.text, DEFAULT_STEP_TIMEOUT_MS);
        break;
      case 'assertUrl':
        await runner.assertUrl(step.url);
        break;
    }
    return { status: 'passed', durationMs: Date.now() - start };
  } catch (err) {
    return { status: 'failed', error: (err as Error).message, durationMs: Date.now() - start };
  }
}
