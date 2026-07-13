import { HttpException } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

function makeSupabaseMock(result: { data: unknown; error: { message: string } | null }): SupabaseClient {
  return {
    from: () => ({
      select: () => ({
        limit: () => Promise.resolve(result),
      }),
    }),
  } as unknown as SupabaseClient;
}

describe('HealthController', () => {
  it('returns status ok / db ok when the client query resolves without error', async () => {
    const supabase = makeSupabaseMock({ data: [], error: null });
    const controller = new HealthController(new HealthService(supabase));

    await expect(controller.check()).resolves.toEqual({ status: 'ok', db: 'ok' });
  });

  it('throws a 503 HttpException with db: error when the client query resolves with an error', async () => {
    const supabase = makeSupabaseMock({ data: null, error: { message: 'relation "projects" does not exist' } });
    const controller = new HealthController(new HealthService(supabase));

    await expect(controller.check()).rejects.toMatchObject({
      status: 503,
      response: { status: 'error', db: 'error' },
    });
  });

  it('throws a 503 HttpException with db: error when the client query rejects', async () => {
    const supabase = {
      from: () => ({
        select: () => ({
          limit: () => Promise.reject(new Error('network down')),
        }),
      }),
    } as unknown as SupabaseClient;
    const controller = new HealthController(new HealthService(supabase));

    let caught: unknown;
    try {
      await controller.check();
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(HttpException);
    expect((caught as HttpException).getStatus()).toBe(503);
    expect((caught as HttpException).getResponse()).toEqual({ status: 'error', db: 'error' });
  });
});
