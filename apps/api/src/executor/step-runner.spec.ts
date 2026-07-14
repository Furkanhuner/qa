import { describe, expect, it, vi } from 'vitest';
import type { UiStep } from '@qratix/shared';
import { executeStep, selectorOrUrlOf, type StepRunner } from './step-runner';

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

describe('executeStep', () => {
  it('dispatches a navigate step and reports passed', async () => {
    const runner = makeRunner();
    const step: UiStep = { action: 'navigate', url: 'https://example.test' };

    const result = await executeStep(runner, step);

    expect(result.status).toBe('passed');
    expect(runner.navigate).toHaveBeenCalledWith('https://example.test', expect.any(Number));
  });

  it('turns a rejected assertion into a failed result with the error message, not a thrown error', async () => {
    const runner = makeRunner({ assertVisible: vi.fn().mockRejectedValue(new Error('element not visible')) });
    const step: UiStep = { action: 'assertVisible', selector: '[data-test="error"]' };

    const result = await executeStep(runner, step);

    expect(result.status).toBe('failed');
    expect(result.error).toBe('element not visible');
  });

  it('uses the step-supplied timeout for waitFor', async () => {
    const runner = makeRunner();
    const step: UiStep = { action: 'waitFor', selector: '#spinner', timeoutMs: 1234 };

    await executeStep(runner, step);

    expect(runner.waitFor).toHaveBeenCalledWith('#spinner', 1234);
  });

  it('assertUrl does not need a locator/timeout', async () => {
    const runner = makeRunner();
    const step: UiStep = { action: 'assertUrl', url: '/dashboard' };

    const result = await executeStep(runner, step);

    expect(result.status).toBe('passed');
    expect(runner.assertUrl).toHaveBeenCalledWith('/dashboard');
  });
});

describe('selectorOrUrlOf', () => {
  it('returns url for navigate/assertUrl and selector otherwise', () => {
    expect(selectorOrUrlOf({ action: 'navigate', url: 'https://x' })).toBe('https://x');
    expect(selectorOrUrlOf({ action: 'assertUrl', url: 'https://y' })).toBe('https://y');
    expect(selectorOrUrlOf({ action: 'click', selector: '#a' })).toBe('#a');
  });
});
