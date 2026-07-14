import { Injectable, Logger, NotFoundException, OnApplicationBootstrap, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { RunEvent, StartRunRequestDto, TestRun, UiPlan } from '@qratix/shared';
import type { Env } from '../config/env.schema';
import { ProjectsService } from '../projects/projects.service';
import { TestDefinitionsService } from '../tests/test-definitions.service';
import { ArtifactsService } from './artifacts.service';
import { PlaywrightRunSessionFactory } from './playwright-step-runner';
import { runEngine, type RunStepResult } from './run-engine';
import { RunQueueService } from './run-queue.service';
import { RunsService, type RunWithSteps } from './runs.service';
import { buildResolutionContext, UnresolvableVariableError, validatePlanRefs } from './variable-resolution';

@Injectable()
export class ExecutorService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ExecutorService.name);

  constructor(
    private readonly runs: RunsService,
    private readonly tests: TestDefinitionsService,
    private readonly projects: ProjectsService,
    private readonly artifacts: ArtifactsService,
    private readonly queue: RunQueueService,
    private readonly eventEmitter: EventEmitter2,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Section 10: runs stuck mid-flight from a previous process are not resumable — mark them failed at boot. */
  async onApplicationBootstrap(): Promise<void> {
    await this.runs.markInterruptedAsFailed();
  }

  async startRun(testId: string, dto: StartRunRequestDto): Promise<TestRun> {
    const test = await this.tests.findOne(testId);

    if (test.type !== 'ui' || test.plan === null) {
      throw new UnprocessableEntityException('Only UI tests with a saved plan can be executed');
    }
    // The Plan union only has a 'ui' branch today; the type check above is
    // the runtime enforcement of that (Phase 2 adds an 'api' branch).
    const plan = test.plan as UiPlan;

    const environment = await this.runs.findRawEnvironment(dto.environment_id);
    if (environment.project_id !== test.project_id) {
      throw new UnprocessableEntityException('The environment does not belong to the same project as the test');
    }

    const project = await this.projects.findOne(test.project_id);

    // Validate the whole plan's {{env.*}} references BEFORE creating any
    // run row — an unresolvable reference rejects the request outright
    // rather than leaving a queued run behind that can never execute.
    const ctx = buildResolutionContext(project, environment);
    try {
      validatePlanRefs(plan, ctx);
    } catch (err) {
      if (err instanceof UnresolvableVariableError) {
        throw new UnprocessableEntityException(err.message);
      }
      throw err;
    }

    const run = await this.runs.createRun(test.id, environment.id, plan);

    void this.queue
      .enqueue(() => this.executeJob(run.id, test.id, plan, dto.environment_id, test.retries))
      .catch((err) => this.logger.error(`run ${run.id} job rejected: ${(err as Error).message}`));

    return run;
  }

  async listRuns(testId: string): Promise<TestRun[]> {
    await this.tests.findOne(testId); // 404 for unknown tests
    return this.runs.listForTest(testId);
  }

  async getRun(runId: string): Promise<RunWithSteps> {
    return this.runs.getWithSteps(runId);
  }

  async getScreenshotUrl(runId: string, index: number): Promise<{ url: string }> {
    const step = await this.runs.findRunStep(runId, index);
    if (!step.screenshot_path) {
      throw new NotFoundException('No screenshot available for this step');
    }
    const url = await this.artifacts.createSignedUrl(step.screenshot_path);
    return { url };
  }

  private async executeJob(
    runId: string,
    definitionId: string,
    plan: UiPlan,
    environmentId: string,
    retries: number,
  ): Promise<void> {
    const emit = (event: RunEvent) => this.eventEmitter.emit(`run.${runId}`, event);

    try {
      await this.runs.markRunning(runId);

      // Refetch environment/project at execution time rather than reusing
      // the context built in startRun(): Section 5 resolution happens at
      // runtime, and the in-process queue can delay execution long enough
      // for environment values to have changed since the request.
      const environment = await this.runs.findRawEnvironment(environmentId);
      const project = await this.projects.findOne(environment.project_id);
      const ctx = buildResolutionContext(project, environment);

      const screenshotMode = this.config.get('SCREENSHOT_MODE', { infer: true });
      const shouldScreenshot = (status: 'passed' | 'failed') => screenshotMode === 'all' || status === 'failed';

      const result = await runEngine(runId, plan, ctx, {
        sessionFactory: new PlaywrightRunSessionFactory(),
        emit,
        shouldScreenshot,
        maxAttempts: retries + 1,
      });

      await this.persistSteps(runId, result.steps);
      await this.runs.finishRun(runId, result.status, result.durationMs);
      await this.artifacts.enforceRetention(definitionId);
    } catch (err) {
      this.logger.error(`run ${runId} failed unexpectedly: ${(err as Error).message}`);
      try {
        await this.runs.finishRun(runId, 'failed', 0);
      } catch (persistErr) {
        this.logger.error(`could not persist failure for run ${runId}: ${(persistErr as Error).message}`);
      }
      emit({ type: 'run_finished', status: 'failed', duration_ms: 0 });
    }
  }

  /** Uploads screenshots only for the steps run-engine actually returned (the final attempt). */
  private async persistSteps(runId: string, steps: RunStepResult[]): Promise<void> {
    const withScreenshots = await Promise.all(
      steps.map(async (step) => ({
        index: step.index,
        action: step.action,
        selectorOrUrl: step.selectorOrUrl,
        status: step.status,
        error: step.error,
        durationMs: step.durationMs,
        screenshotPath: step.screenshot
          ? await this.artifacts.uploadScreenshot(runId, step.index, step.screenshot)
          : null,
      })),
    );

    await this.runs.persistSteps(runId, withScreenshots);
  }
}
