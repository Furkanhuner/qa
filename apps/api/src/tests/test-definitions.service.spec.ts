import { describe, expect, it, vi } from 'vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { TestDefinitionsService } from './test-definitions.service';
import type { SupabaseClient } from '@supabase/supabase-js';

/** Minimal thenable query-builder mock resolving to the given result. */
function chain(result: { data?: unknown; error?: unknown }) {
  const builder: Record<string, unknown> = {};
  for (const method of ['insert', 'select', 'single', 'eq', 'order', 'in', 'update', 'delete']) {
    builder[method] = vi.fn().mockReturnValue(builder);
  }
  (builder as { then: unknown }).then = (resolve: (v: unknown) => unknown) => resolve(result);
  return builder;
}

function serviceWith(result: { data?: unknown; error?: unknown }) {
  const from = vi.fn().mockReturnValue(chain(result));
  return new TestDefinitionsService({ from } as unknown as SupabaseClient);
}

const dto = { key: 'login-negative', title: 'Login fails', type: 'ui' as const, instruction: 'try bad login', retries: 0 };

describe('TestDefinitionsService', () => {
  it('maps a duplicate key slug to 409', async () => {
    const service = serviceWith({ data: null, error: { code: '23505', message: 'duplicate key' } });
    await expect(service.create('p1', dto)).rejects.toBeInstanceOf(ConflictException);
  });

  it('flattens nested test_tags rows into a tags array', async () => {
    const row = {
      id: 't1',
      project_id: 'p1',
      ...dto,
      plan: null,
      manual_steps: null,
      created_at: 'now',
      test_tags: [{ tags: { id: 'tag1', project_id: 'p1', name: 'smoke', color: '#ff0000', created_at: 'now' } }, { tags: null }],
    };
    const service = serviceWith({ data: row, error: null });
    const result = await service.findOne('t1');
    expect(result.tags).toEqual([expect.objectContaining({ name: 'smoke' })]);
    expect('test_tags' in result).toBe(false);
  });

  it('maps missing test to 404', async () => {
    const service = serviceWith({ data: null, error: { code: 'PGRST116', message: '0 rows' } });
    await expect(service.findOne('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns [] for a tag filter with no assignments without querying tests', async () => {
    const from = vi.fn().mockReturnValue(chain({ data: [], error: null }));
    const service = new TestDefinitionsService({ from } as unknown as SupabaseClient);
    const result = await service.findAllForProject('p1', 'tag-with-no-tests');
    expect(result).toEqual([]);
    expect(from).toHaveBeenCalledTimes(1); // only test_tags, never test_definitions
  });
});
