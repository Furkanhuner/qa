import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { UiPlan } from '@qratix/shared';
import { RunsService } from './runs.service';

describe('RunsService.createRun', () => {
  it('persists plan_snapshot as the untouched template (secrets stay unresolved)', async () => {
    const plan: UiPlan = {
      type: 'ui',
      target: '{{env.base_url}}/login',
      steps: [
        { action: 'navigate', url: '{{env.base_url}}/login' },
        { action: 'fill', selector: '#password', value: '{{env.PASSWORD}}' },
      ],
    };

    const insertArgs = vi.fn();
    const insertedRow = {
      id: 'run-1',
      definition_id: 'def-1',
      suite_run_id: null,
      environment_id: 'env-1',
      status: 'queued',
      duration_ms: null,
      plan_snapshot: plan,
      ai_summary: null,
      provider: 'saved-plan',
      started_at: null,
      finished_at: null,
    };

    const supabase = {
      from: () => ({
        insert: (payload: unknown) => {
          insertArgs(payload);
          return {
            select: () => ({
              single: () => Promise.resolve({ data: insertedRow, error: null }),
            }),
          };
        },
      }),
    } as unknown as SupabaseClient;

    const service = new RunsService(supabase);
    const result = await service.createRun('def-1', 'env-1', plan);

    // The template is inserted AS-IS: no {{...}} ref has been resolved.
    expect(insertArgs).toHaveBeenCalledWith(
      expect.objectContaining({ plan_snapshot: plan, provider: 'saved-plan', status: 'queued' }),
    );
    expect(result.plan_snapshot).toEqual(plan);
    expect(JSON.stringify(result.plan_snapshot)).toContain('{{env.PASSWORD}}');
  });
});

describe('RunsService.persistSteps', () => {
  it('inserts one row per step and no-ops for an empty list', async () => {
    const insertArgs = vi.fn();
    const supabase = {
      from: () => ({
        insert: (payload: unknown) => {
          insertArgs(payload);
          return Promise.resolve({ error: null });
        },
      }),
    } as unknown as SupabaseClient;

    const service = new RunsService(supabase);
    await service.persistSteps('run-1', []);
    expect(insertArgs).not.toHaveBeenCalled();

    await service.persistSteps('run-1', [
      {
        index: 0,
        action: 'navigate',
        selectorOrUrl: 'https://example.test',
        status: 'passed',
        durationMs: 12,
        screenshotPath: null,
      },
    ]);
    expect(insertArgs).toHaveBeenCalledWith([
      expect.objectContaining({ run_id: 'run-1', index: 0, action: 'navigate', status: 'passed' }),
    ]);
  });
});
