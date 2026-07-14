import { describe, expect, it } from 'vitest';
import { buildSystemPrompt, buildUserPrompt, type ReporterContext, type ReporterStep } from './prompt';

const passingSteps: ReporterStep[] = [
  { index: 0, action: 'navigate', selectorOrUrl: 'https://example.test', status: 'passed', durationMs: 120 },
  { index: 1, action: 'click', selectorOrUrl: '#login-button', status: 'passed', durationMs: 45 },
];

const failingSteps: ReporterStep[] = [
  { index: 0, action: 'navigate', selectorOrUrl: 'https://example.test', status: 'passed', durationMs: 120 },
  {
    index: 1,
    action: 'click',
    selectorOrUrl: '#login-button',
    status: 'failed',
    durationMs: 5000,
    error: 'Timeout waiting for element "#login-button"',
  },
];

function ctxOf(overrides: Partial<ReporterContext>): ReporterContext {
  return {
    title: 'Login works',
    instruction: 'log in as a normal user',
    status: 'passed',
    attempts: 1,
    steps: passingSteps,
    locale: 'en',
    ...overrides,
  };
}

describe('reporter prompt builders', () => {
  describe('buildSystemPrompt', () => {
    it('asks for English output for locale=en', () => {
      const prompt = buildSystemPrompt('en');
      expect(prompt).toContain('English');
      expect(prompt).not.toContain('Turkish');
    });

    it('asks for Turkish output for locale=tr', () => {
      const prompt = buildSystemPrompt('tr');
      expect(prompt).toContain('Turkish');
    });

    it('asks the model to judge PRODUCT BUG vs TEST ISSUE for failures', () => {
      const prompt = buildSystemPrompt('en');
      expect(prompt).toContain('PRODUCT BUG');
      expect(prompt).toContain('TEST ISSUE');
    });
  });

  describe('buildUserPrompt', () => {
    it('includes the status, attempts, and each step with its status/error', () => {
      const prompt = buildUserPrompt(ctxOf({ status: 'passed_retried', attempts: 2 }));

      expect(prompt).toContain('Final status: passed_retried');
      expect(prompt).toContain('Attempts used: 2');
      expect(prompt).toContain('navigate on https://example.test');
      expect(prompt).toContain('click on #login-button');
      expect(prompt).toContain('status=passed');
    });

    it('includes the failing step error message and a dedicated failing-step detail line', () => {
      const prompt = buildUserPrompt(ctxOf({ status: 'failed', steps: failingSteps }));

      expect(prompt).toContain('error="Timeout waiting for element "#login-button""');
      expect(prompt).toContain('Failing step detail: step 1');
      expect(prompt).toContain('Timeout waiting for element "#login-button"');
    });

    it('omits the failing-step detail line when the run passed', () => {
      const prompt = buildUserPrompt(ctxOf({ status: 'passed', steps: passingSteps }));
      expect(prompt).not.toContain('Failing step detail');
    });

    it('includes the title and instruction verbatim', () => {
      const prompt = buildUserPrompt(ctxOf({ title: 'Checkout flow', instruction: 'buy one item and pay' }));
      expect(prompt).toContain('Test title: Checkout flow');
      expect(prompt).toContain('Test instruction: buy one item and pay');
    });
  });
});
