import { EventEmitter2 } from '@nestjs/event-emitter';
import { describe, expect, it, vi } from 'vitest';
import type { UiPlan } from '@qratix/shared';
import type { ReporterService } from '../reporter/reporter.service';
import { ExecutorService } from './executor.service';

/**
 * Fakes out the real browser session so startRun -> executeJob can run to
 * completion without launching Playwright. Every step in these tests
 * succeeds, so the run always finishes 'passed'.
 */
vi.mock('./playwright-step-runner', () => ({
  PlaywrightRunSessionFactory: vi.fn().mockImplementation(() => ({
    create: vi.fn().mockResolvedValue({
      runner: {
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
      },
      close: vi.fn().mockResolvedValue(undefined),
    }),
  })),
}));

const plan: UiPlan = {
  type: 'ui',
  target: 'https://example.test',
  steps: [{ action: 'navigate', url: 'https://example.test' }],
};

const test = {
  id: 'test-1',
  project_id: 'proj-1',
  type: 'ui' as const,
  plan,
  title: 'Login works',
  instruction: 'log in as a normal user and confirm the dashboard loads',
  retries: 0,
};

const environment = {
  id: 'env-1',
  project_id: 'proj-1',
  base_url_override: null,
  variables: {},
};

const project = {
  id: 'proj-1',
  base_url: 'https://example.test',
};

function makeService() {
  const runs = {
    findRawEnvironment: vi.fn().mockResolvedValue(environment),
    createRun: vi.fn().mockResolvedValue({ id: 'run-1', status: 'queued' }),
    markRunning: vi.fn().mockResolvedValue(undefined),
    finishRun: vi.fn().mockResolvedValue(undefined),
    persistSteps: vi.fn().mockResolvedValue(undefined),
  };
  const tests = { findOne: vi.fn().mockResolvedValue(test) };
  const projects = { findOne: vi.fn().mockResolvedValue(project) };
  const artifacts = {
    uploadScreenshot: vi.fn().mockResolvedValue(null),
    enforceRetention: vi.fn().mockResolvedValue(undefined),
  };
  // startRun fires the job with `void queue.enqueue(...)` (fire-and-forget —
  // see executor.service.ts) so it does NOT wait for the job to finish.
  // Capture the job promise here so the test can await it explicitly.
  const jobPromises: Promise<unknown>[] = [];
  const queue = {
    enqueue: vi.fn().mockImplementation((task: () => Promise<unknown>) => {
      const jobPromise = task();
      jobPromises.push(jobPromise);
      return jobPromise;
    }),
  };
  const eventEmitter = new EventEmitter2();
  const config = { get: vi.fn().mockReturnValue('off') };
  const reporter = { reportRun: vi.fn().mockResolvedValue(undefined) };

  const service = new ExecutorService(
    runs as never,
    tests as never,
    projects as never,
    artifacts as never,
    queue as never,
    eventEmitter,
    config as never,
    reporter as unknown as ReporterService,
  );

  return { service, runs, tests, projects, artifacts, reporter, jobPromises };
}

describe('ExecutorService reporter integration', () => {
  it('invokes the reporter with the run locale and the final status/steps after a run completes', async () => {
    const { service, reporter, jobPromises } = makeService();

    await service.startRun('test-1', { environment_id: 'env-1', locale: 'tr' });
    await Promise.all(jobPromises);

    expect(reporter.reportRun).toHaveBeenCalledTimes(1);
    const [runId, ctx] = reporter.reportRun.mock.calls[0];
    expect(runId).toBe('run-1');
    expect(ctx).toMatchObject({
      title: 'Login works',
      instruction: 'log in as a normal user and confirm the dashboard loads',
      status: 'passed',
      attempts: 1,
      locale: 'tr',
    });
    expect(ctx.steps).toHaveLength(1);
    expect(ctx.steps[0]).toMatchObject({ action: 'navigate', status: 'passed' });
  });

  it('plumbs an "en" locale through to the reporter as well', async () => {
    const { service, reporter, jobPromises } = makeService();

    await service.startRun('test-1', { environment_id: 'env-1', locale: 'en' });
    await Promise.all(jobPromises);

    expect(reporter.reportRun).toHaveBeenCalledTimes(1);
    const [, ctx] = reporter.reportRun.mock.calls[0];
    expect(ctx.locale).toBe('en');
  });
});
