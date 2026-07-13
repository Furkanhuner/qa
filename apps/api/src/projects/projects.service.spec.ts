import { HttpException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { ProjectsService } from './projects.service';

const NOW = '2026-07-13T00:00:00.000Z';

describe('ProjectsService', () => {
  describe('create', () => {
    it('inserts the project then its default environment, and returns the project', async () => {
      const project = { id: 'proj-1', name: 'Test', base_url: 'https://example.com', openapi_source: null, created_at: NOW };
      const environmentInsert = vi.fn();

      const supabase = {
        from: (table: string) => {
          if (table === 'projects') {
            return {
              insert: () => ({
                select: () => ({
                  single: () => Promise.resolve({ data: project, error: null }),
                }),
              }),
            };
          }
          if (table === 'environments') {
            return {
              insert: (payload: unknown) => {
                environmentInsert(payload);
                return {
                  select: () => ({
                    single: () =>
                      Promise.resolve({
                        data: { id: 'env-1', project_id: project.id, name: 'default', base_url_override: null, variables: {}, created_at: NOW },
                        error: null,
                      }),
                  }),
                };
              },
            };
          }
          throw new Error(`unexpected table ${table}`);
        },
      } as unknown as SupabaseClient;

      const service = new ProjectsService(supabase);
      const result = await service.create({ name: 'Test', base_url: 'https://example.com' });

      expect(result).toEqual(project);
      expect(environmentInsert).toHaveBeenCalledWith({
        project_id: project.id,
        name: 'default',
        base_url_override: null,
        variables: {},
      });
    });

    it('cleans up the project and throws a 500 when the environment insert fails', async () => {
      const project = { id: 'proj-1', name: 'Test', base_url: 'https://example.com', openapi_source: null, created_at: NOW };
      const deleteEq = vi.fn(() => Promise.resolve({ error: null }));

      const supabase = {
        from: (table: string) => {
          if (table === 'projects') {
            return {
              insert: () => ({
                select: () => ({
                  single: () => Promise.resolve({ data: project, error: null }),
                }),
              }),
              delete: () => ({
                eq: deleteEq,
              }),
            };
          }
          if (table === 'environments') {
            return {
              insert: () => ({
                select: () => ({
                  single: () =>
                    Promise.resolve({ data: null, error: { code: '23503', message: 'boom', details: '', hint: '' } }),
                }),
              }),
            };
          }
          throw new Error(`unexpected table ${table}`);
        },
      } as unknown as SupabaseClient;

      const service = new ProjectsService(supabase);

      await expect(service.create({ name: 'Test', base_url: 'https://example.com' })).rejects.toBeInstanceOf(
        InternalServerErrorException,
      );
      expect(deleteEq).toHaveBeenCalledWith('id', project.id);
    });
  });

  describe('findOne', () => {
    it('maps a PGRST116 (0 rows) error to NotFoundException', async () => {
      const supabase = {
        from: () => ({
          select: () => ({
            eq: () => ({
              single: () =>
                Promise.resolve({ data: null, error: { code: 'PGRST116', message: 'no rows', details: '', hint: '' } }),
            }),
          }),
        }),
      } as unknown as SupabaseClient;

      const service = new ProjectsService(supabase);

      const caught = await service.findOne('missing-id').catch((err: unknown) => err);
      expect(caught).toBeInstanceOf(NotFoundException);
      expect((caught as HttpException).getStatus()).toBe(404);
    });
  });
});
