import { maskSecrets, type RunEvent, type TestRunStatus, type UiPlan, type UiStep } from '@qratix/shared';
import { executeStep, selectorOrUrlOf, type RunSessionFactory, type StepRunner } from './step-runner';
import { resolveStep, type ResolutionContext } from './variable-resolution';

export interface RunStepResult {
  index: number;
  action: string;
  selectorOrUrl: string;
  status: 'passed' | 'failed';
  /** Already masked (Section 5 secret rule). */
  error?: string;
  durationMs: number;
  /** In-memory only — the caller decides whether/where to upload it. */
  screenshot: Buffer | null;
}

export interface RunEngineResult {
  status: TestRunStatus;
  steps: RunStepResult[];
  attempts: number;
  durationMs: number;
}

export interface RunEngineDeps {
  sessionFactory: RunSessionFactory;
  /** Payloads must already be plan-agnostic strings/booleans — this function masks them itself before calling emit. */
  emit: (event: RunEvent) => void;
  shouldScreenshot: (stepStatus: 'passed' | 'failed') => boolean;
  /** test_definitions.retries (0-2) + 1. */
  maxAttempts: number;
}

/**
 * Executes `plan` against `ctx`, retrying the WHOLE plan on failure up to
 * `maxAttempts` times (Section 3/4). Zero LLM calls — deterministic only
 * (invariant 2).
 *
 * Design decisions (see implementer report for the full rationale):
 *  - the first failed step stops that attempt; remaining steps are neither
 *    executed nor recorded.
 *  - only the FINAL attempt's steps are returned by this function (and are
 *    the only ones the caller persists) — earlier, discarded attempts are
 *    still streamed live via SSE (including a `log` event marking the
 *    retry) but their step data/screenshots are never uploaded or stored.
 */
export async function runEngine(
  runId: string,
  plan: UiPlan,
  ctx: ResolutionContext,
  deps: RunEngineDeps,
): Promise<RunEngineResult> {
  const overallStart = Date.now();
  deps.emit({ type: 'run_started', run_id: runId });

  let lastAttemptSteps: RunStepResult[] = [];
  let attemptPassed = false;
  let attemptsRun = 0;

  for (let attempt = 1; attempt <= deps.maxAttempts; attempt++) {
    attemptsRun = attempt;

    if (attempt > 1) {
      deps.emit({
        type: 'log',
        message: maskSecrets(`retry attempt ${attempt}/${deps.maxAttempts}`, ctx.secretValues),
      });
    }

    const stepResults: RunStepResult[] = [];
    let attemptFailed = false;

    try {
      const session = await deps.sessionFactory.create();
      try {
        attemptFailed = await runAttempt(session.runner, plan, ctx, deps, stepResults);
      } finally {
        await session.close();
      }
    } catch (err) {
      attemptFailed = true;
      deps.emit({
        type: 'log',
        message: maskSecrets(`attempt ${attempt} could not run: ${(err as Error).message}`, ctx.secretValues),
      });
    }

    lastAttemptSteps = stepResults;
    if (!attemptFailed) {
      attemptPassed = true;
      break;
    }
  }

  const status: TestRunStatus = attemptPassed ? (attemptsRun > 1 ? 'passed_retried' : 'passed') : 'failed';
  const durationMs = Date.now() - overallStart;

  deps.emit({ type: 'run_finished', status, duration_ms: durationMs });

  return { status, steps: lastAttemptSteps, attempts: attemptsRun, durationMs };
}

/** Runs every step of one attempt in order; returns whether the attempt failed. */
async function runAttempt(
  runner: StepRunner,
  plan: UiPlan,
  ctx: ResolutionContext,
  deps: RunEngineDeps,
  stepResults: RunStepResult[],
): Promise<boolean> {
  for (let index = 0; index < plan.steps.length; index++) {
    const step: UiStep = plan.steps[index];
    const resolvedStep = resolveStep(step, ctx);
    const selectorOrUrl = maskSecrets(selectorOrUrlOf(resolvedStep), ctx.secretValues);

    deps.emit({ type: 'step_started', index, action: step.action, selector_or_url: selectorOrUrl });

    const result = await executeStep(runner, resolvedStep);
    const maskedError = result.error ? maskSecrets(result.error, ctx.secretValues) : undefined;

    let screenshot: Buffer | null = null;
    if (deps.shouldScreenshot(result.status)) {
      screenshot = await safeScreenshot(runner);
    }

    stepResults.push({
      index,
      action: step.action,
      selectorOrUrl,
      status: result.status,
      error: maskedError,
      durationMs: result.durationMs,
      screenshot,
    });

    deps.emit({
      type: 'step_finished',
      index,
      status: result.status,
      duration_ms: result.durationMs,
      error: maskedError,
      screenshot_available: screenshot !== null,
    });

    if (result.status === 'failed') {
      return true; // first failed step stops the run — later steps are not executed/recorded
    }
  }
  return false;
}

async function safeScreenshot(runner: Pick<StepRunner, 'screenshot'>): Promise<Buffer | null> {
  try {
    return await runner.screenshot();
  } catch {
    return null;
  }
}
