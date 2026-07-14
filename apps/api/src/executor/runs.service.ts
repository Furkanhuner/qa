import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Environment, RunStep, TestRun, TestRunStatus, UiPlan } from '@qratix/shared';
import { mapSupabaseError } from '../common/supabase-error';
import { SUPABASE_CLIENT } from '../supabase/supabase.module';

export type RunWithSteps = TestRun & { run_steps: RunStep[] };

/** Shape persisted per final-attempt step (see run-engine.ts for why only the final attempt is ever passed in here). */
export interface PersistableStep {
  index: number;
  action: string;
  selectorOrUrl: string;
  status: 'passed' | 'failed';
  error?: string;
  durationMs: number;
  screenshotPath: string | null;
}

@Injectable()
export class RunsService {
  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  /**
   * Fetches the RAW environment row (unmasked secret values) directly by
   * table name rather than going through EnvironmentsService. That service
   * masks secret values on every public method by design (Section 9
   * invariant 6 — those are API response paths) and deliberately exposes
   * no raw accessor. The executor needs the real secret values to actually
   * drive the browser, so it reads the table itself instead of widening
   * EnvironmentsService's public surface for an internal-only need.
   */
  async findRawEnvironment(id: string): Promise<Environment> {
    const { data, error } = await this.supabase.from('environments').select('*').eq('id', id).single();
    if (error) {
      mapSupabaseError(error, 'Environment not found');
    }
    return data as Environment;
  }

  /** plan is inserted AS-IS (the unresolved template) — see Section 5's secret rule / invariant 6. */
  async createRun(definitionId: string, environmentId: string, plan: UiPlan): Promise<TestRun> {
    const { data, error } = await this.supabase
      .from('test_runs')
      .insert({
        definition_id: definitionId,
        environment_id: environmentId,
        status: 'queued',
        plan_snapshot: plan,
        // Design decision: `provider` records which LLM produced a plan;
        // a run started from an already-saved plan has no provider call in
        // its own right, so it is recorded as the literal 'saved-plan'
        // rather than a real LLM provider name.
        provider: 'saved-plan',
      })
      .select()
      .single();

    if (error) {
      mapSupabaseError(error, undefined);
    }
    return data as TestRun;
  }

  async markRunning(runId: string): Promise<void> {
    const { error } = await this.supabase
      .from('test_runs')
      .update({ status: 'running', started_at: new Date().toISOString() })
      .eq('id', runId);
    if (error) {
      mapSupabaseError(error, undefined);
    }
  }

  async finishRun(runId: string, status: TestRunStatus, durationMs: number): Promise<void> {
    const { error } = await this.supabase
      .from('test_runs')
      .update({ status, duration_ms: durationMs, finished_at: new Date().toISOString() })
      .eq('id', runId);
    if (error) {
      mapSupabaseError(error, undefined);
    }
  }

  /** Reporter (Section 3, module 7): writes the AI-generated run interpretation. Never called with a null summary — the reporter simply skips the write on failure. */
  async updateAiSummary(runId: string, summary: string): Promise<void> {
    const { error } = await this.supabase.from('test_runs').update({ ai_summary: summary }).eq('id', runId);
    if (error) {
      mapSupabaseError(error, undefined);
    }
  }

  /** Section 10: runs stuck in queued/running from a previous process are not resumable. */
  async markInterruptedAsFailed(): Promise<void> {
    const { error } = await this.supabase
      .from('test_runs')
      .update({ status: 'failed', ai_summary: 'interrupted: api restarted' })
      .in('status', ['queued', 'running']);
    if (error) {
      mapSupabaseError(error, undefined);
    }
  }

  /** Persists ONLY the final attempt's steps (see run-engine.ts design notes). */
  async persistSteps(runId: string, steps: PersistableStep[]): Promise<void> {
    if (steps.length === 0) return;

    const { error } = await this.supabase.from('run_steps').insert(
      steps.map((step) => ({
        run_id: runId,
        index: step.index,
        action: step.action,
        selector_or_url: step.selectorOrUrl,
        status: step.status,
        error: step.error ?? null,
        duration_ms: step.durationMs,
        screenshot_path: step.screenshotPath,
      })),
    );
    if (error) {
      mapSupabaseError(error, undefined);
    }
  }

  async listForTest(testId: string): Promise<TestRun[]> {
    const { data, error } = await this.supabase
      .from('test_runs')
      .select('*')
      .eq('definition_id', testId)
      .order('created_at', { ascending: false });
    if (error) {
      mapSupabaseError(error, undefined);
    }
    return data as TestRun[];
  }

  /** Cross-project recent runs for the dashboard, with the test title joined in. */
  async listRecent(limit: number): Promise<(TestRun & { test_definitions: { title: string; project_id: string } | null })[]> {
    const { data, error } = await this.supabase
      .from('test_runs')
      .select('*, test_definitions(title, project_id)')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) {
      mapSupabaseError(error, undefined);
    }
    return data as (TestRun & { test_definitions: { title: string; project_id: string } | null })[];
  }

  async getWithSteps(runId: string): Promise<RunWithSteps> {
    const { data, error } = await this.supabase.from('test_runs').select('*').eq('id', runId).single();
    if (error) {
      mapSupabaseError(error, 'Run not found');
    }

    const { data: steps, error: stepsError } = await this.supabase
      .from('run_steps')
      .select('*')
      .eq('run_id', runId)
      .order('index', { ascending: true });
    if (stepsError) {
      mapSupabaseError(stepsError, undefined);
    }

    return { ...(data as TestRun), run_steps: (steps ?? []) as RunStep[] };
  }

  async findRunStep(runId: string, index: number): Promise<RunStep> {
    const { data, error } = await this.supabase
      .from('run_steps')
      .select('*')
      .eq('run_id', runId)
      .eq('index', index)
      .maybeSingle();
    if (error) {
      mapSupabaseError(error, undefined);
    }
    if (!data) {
      throw new NotFoundException('Run step not found');
    }
    return data as RunStep;
  }
}
