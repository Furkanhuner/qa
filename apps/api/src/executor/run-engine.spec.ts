import { describe, expect, it, vi } from 'vitest';
import type { UiPlan } from '@qratix/shared';
import { runEngine } from './run-engine';
import type { RunSession, RunSessionFactory, StepRunner } from './step-runner';
import type { ResolutionContext } from './variable-resolution';

function makeRunner(overrides: Partial<StepRunner> = {}): StepRunner {
  return {
    navigate: vi.fn().mockResolvedValue(undefined),
    fill: vi.fn().mockResolvedValue(undefined),
    click: vi.fn().mockResolvedValue(undefined),
    select: vi.fn().mockResolvedValue(undefined),
    hover: vi.fn().mockResolvedValue(undefined),
    waitFor: vi.fn().mockResolvedValue(undefined),
    assertVisible: vi.fn().mockResolvedValue(undefined),
    assertText: vi.fn().mockResolvedValue(undefined),
    assertUrl: vi.fn().mockResolvedValue(undefined),
    screenshot: vi.fn().mockResolvedValue(Buffer.from('')),
    ...overrides,
  };
}

/** Each call to create() hands back the next runner in the list (last one repeats). */
function sessionFactoryOf(...runners: StepRunner[]): RunSessionFactory {
  let call = 0;
  return {
    create: vi.fn().mockImplementation(async (): Promise<RunSession> => {
      const runner = runners[Math.min(call, runners.length - 1)];
      call++;
      return { runner, close: vi.fn().mockResolvedValue(undefined) };
    }),
  };
}

const ctx: ResolutionContext = { baseUrl: 'https://example.test', variables: {}, secretValues: [] };

const twoStepPlan: UiPlan = {
  type: 'ui',
  target: 'https://example.test',
  steps: [
    { action: 'navigate', url: 'https://example.test' },
    { action: 'click', selector: '#btn' },
  ],
};

describe('runEngine', () => {
  it('emits run_started, step_started/step_finished per step, then run_finished for a passing 2-step plan', async () => {
    const runner = makeRunner();
    const events: string[] = [];

    const result = await runEngine('run-1', twoStepPlan, ctx, {
      sessionFactory: sessionFactoryOf(runner),
      emit: (event) => events.push(event.type),
      shouldScreenshot: () => false,
      maxAttempts: 1,
    });

    expect(events).toEqual([
      'run_started',
      'step_started',
      'step_finished',
      'step_started',
      'step_finished',
      'run_finished',
    ]);
    expect(result.status).toBe('passed');
    expect(result.attempts).toBe(1);
    expect(result.steps).toHaveLength(2);
  });

  it('fail -> retry -> pass yields passed_retried', async () => {
    const failing = makeRunner({ click: vi.fn().mockRejectedValue(new Error('boom')) });
    const passing = makeRunner();
    const plan: UiPlan = { type: 'ui', target: 'x', steps: [{ action: 'click', selector: '#btn' }] };

    const result = await runEngine('run-2', plan, ctx, {
      sessionFactory: sessionFactoryOf(failing, passing),
      emit: () => {},
      shouldScreenshot: () => false,
      maxAttempts: 2,
    });

    expect(result.status).toBe('passed_retried');
    expect(result.attempts).toBe(2);
  });

  it('fail -> fail with maxAttempts=2 (retries=1) yields failed', async () => {
    const failing = makeRunner({ click: vi.fn().mockRejectedValue(new Error('boom')) });
    const plan: UiPlan = { type: 'ui', target: 'x', steps: [{ action: 'click', selector: '#btn' }] };

    const result = await runEngine('run-3', plan, ctx, {
      sessionFactory: sessionFactoryOf(failing, failing),
      emit: () => {},
      shouldScreenshot: () => false,
      maxAttempts: 2,
    });

    expect(result.status).toBe('failed');
    expect(result.attempts).toBe(2);
  });

  it('a single successful attempt (no retry needed) yields passed, not passed_retried', async () => {
    const runner = makeRunner();
    const plan: UiPlan = { type: 'ui', target: 'x', steps: [{ action: 'click', selector: '#btn' }] };

    const result = await runEngine('run-4', plan, ctx, {
      sessionFactory: sessionFactoryOf(runner),
      emit: () => {},
      shouldScreenshot: () => false,
      maxAttempts: 3,
    });

    expect(result.status).toBe('passed');
    expect(result.attempts).toBe(1);
  });

  it('stops at the first failed step: remaining steps are not executed or recorded', async () => {
    const runner = makeRunner({ click: vi.fn().mockRejectedValue(new Error('boom')) });
    const plan: UiPlan = {
      type: 'ui',
      target: 'x',
      steps: [
        { action: 'click', selector: '#btn' },
        { action: 'click', selector: '#never' },
      ],
    };

    const result = await runEngine('run-5', plan, ctx, {
      sessionFactory: sessionFactoryOf(runner),
      emit: () => {},
      shouldScreenshot: () => false,
      maxAttempts: 1,
    });

    expect(result.status).toBe('failed');
    expect(result.steps).toHaveLength(1);
    expect(runner.click).toHaveBeenCalledTimes(1);
  });

  it('emits a log event when a retry attempt starts', async () => {
    const failing = makeRunner({ click: vi.fn().mockRejectedValue(new Error('boom')) });
    const passing = makeRunner();
    const plan: UiPlan = { type: 'ui', target: 'x', steps: [{ action: 'click', selector: '#btn' }] };

    const events: { type: string; message?: string }[] = [];
    await runEngine('run-6', plan, ctx, {
      sessionFactory: sessionFactoryOf(failing, passing),
      emit: (event) => events.push(event as { type: string; message?: string }),
      shouldScreenshot: () => false,
      maxAttempts: 2,
    });

    const logs = events.filter((e) => e.type === 'log');
    expect(logs.length).toBeGreaterThan(0);
    expect(logs[0].message).toContain('retry attempt 2/2');
  });

  it('only the final attempt is returned (earlier discarded attempts do not leak into result.steps)', async () => {
    const failing = makeRunner({ click: vi.fn().mockRejectedValue(new Error('boom')) });
    const passing = makeRunner();
    const plan: UiPlan = {
      type: 'ui',
      target: 'x',
      steps: [
        { action: 'click', selector: '#a' },
        { action: 'click', selector: '#b' },
      ],
    };

    const result = await runEngine('run-7', plan, ctx, {
      sessionFactory: sessionFactoryOf(failing, passing),
      emit: () => {},
      shouldScreenshot: () => false,
      maxAttempts: 2,
    });

    expect(result.status).toBe('passed_retried');
    // final (2nd) attempt ran both steps successfully
    expect(result.steps).toHaveLength(2);
    expect(result.steps.every((s) => s.status === 'passed')).toBe(true);
  });
});
