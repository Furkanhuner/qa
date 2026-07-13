import { ConflictException } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { EnvironmentsService } from './environments.service';
import { maskVariables } from './mask-variables';

const NOW = '2026-07-13T00:00:00.000Z';

describe('maskVariables', () => {
  it('masks secret=true entries and leaves secret=false entries untouched', () => {
    const result = maskVariables({
      API_KEY: { value: 'sk-real-value', secret: true },
      BASE_PATH: { value: '/api/v2', secret: false },
    });

    expect(result).toEqual({
      API_KEY: { value: '***', secret: true },
      BASE_PATH: { value: '/api/v2', secret: false },
    });
  });
});

describe('EnvironmentsService', () => {
  function makeEnvironment(variables: Record<string, { value: string; secret: boolean }>) {
    return {
      id: 'env-1',
      project_id: 'proj-1',
      name: 'default',
      base_url_override: null,
      variables,
      created_at: NOW,
    };
  }

  it('findOne() masks secret entries', async () => {
    const stored = makeEnvironment({
      API_KEY: { value: 'sk-real-value', secret: true },
      BASE_PATH: { value: '/api/v2', secret: false },
    });

    const supabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            single: () => Promise.resolve({ data: stored, error: null }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const service = new EnvironmentsService(supabase);
    const result = await service.findOne('env-1');

    expect(result.variables.API_KEY).toEqual({ value: '***', secret: true });
    expect(result.variables.BASE_PATH).toEqual({ value: '/api/v2', secret: false });
  });

  it('findAllForProject() masks each environment in the list', async () => {
    const stored = [makeEnvironment({ API_KEY: { value: 'sk-real-value', secret: true } })];

    const supabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            order: () => Promise.resolve({ data: stored, error: null }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const service = new EnvironmentsService(supabase);
    const result = await service.findAllForProject('proj-1');

    expect(result[0].variables.API_KEY).toEqual({ value: '***', secret: true });
  });

  it('update() reconciles a masked "***" secret back to its stored value before persisting', async () => {
    const stored = makeEnvironment({
      API_KEY: { value: 'sk-real-value', secret: true },
      OTHER: { value: 'x', secret: false },
    });

    const updateArgs = vi.fn();

    const supabase = {
      from: () => ({
        select: (arg?: unknown) => {
          if (arg === '*') {
            return {
              eq: () => ({
                single: () => Promise.resolve({ data: stored, error: null }),
              }),
            };
          }
          return undefined;
        },
        update: (payload: unknown) => {
          updateArgs(payload);
          return {
            eq: () => ({
              select: () => ({
                single: () =>
                  Promise.resolve({
                    data: { ...stored, variables: (payload as { variables: unknown }).variables },
                    error: null,
                  }),
              }),
            }),
          };
        },
      }),
    } as unknown as SupabaseClient;

    const service = new EnvironmentsService(supabase);
    const result = await service.update('env-1', {
      variables: {
        API_KEY: { value: '***', secret: true },
        OTHER: { value: 'changed', secret: false },
      },
    });

    expect(updateArgs).toHaveBeenCalledWith(
      expect.objectContaining({
        variables: {
          API_KEY: { value: 'sk-real-value', secret: true },
          OTHER: { value: 'changed', secret: false },
        },
      }),
    );
    // response is masked (a read), even though the persisted value is real
    expect(result.variables.API_KEY).toEqual({ value: '***', secret: true });
  });

  it('remove() throws ConflictException and does not delete when it is the last environment for its project', async () => {
    const stored = makeEnvironment({});
    const deleteFn = vi.fn();

    const supabase = {
      from: () => ({
        select: (_arg?: unknown, opts?: { count?: string; head?: boolean }) => {
          if (opts?.head) {
            return {
              eq: () => Promise.resolve({ count: 1, error: null }),
            };
          }
          return {
            eq: () => ({
              single: () => Promise.resolve({ data: stored, error: null }),
            }),
          };
        },
        delete: () => {
          deleteFn();
          return { eq: () => Promise.resolve({ error: null }) };
        },
      }),
    } as unknown as SupabaseClient;

    const service = new EnvironmentsService(supabase);

    await expect(service.remove('env-1')).rejects.toBeInstanceOf(ConflictException);
    expect(deleteFn).not.toHaveBeenCalled();
  });
});
