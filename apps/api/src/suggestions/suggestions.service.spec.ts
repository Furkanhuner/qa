import { describe, expect, it, vi } from 'vitest';
import { NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { SuggestionsService } from './suggestions.service';
import { parseSuggestionEnvelope } from './envelope-parser';
import { buildSystemPrompt, buildUserPrompt } from './prompt';
import type { AnalyzerService } from '../analyzer/analyzer.service';
import type { ProjectsService } from '../projects/projects.service';
import type { LLMProvider } from '../llm/llm-provider';
import type { SupabaseClient } from '@supabase/supabase-js';

const inventory = {
  id: '11111111-1111-1111-1111-111111111111',
  project_id: '22222222-2222-2222-2222-222222222222',
  url: 'https://example.test/login',
  elements: [{ selector: '#login-button', visible: true, enabled: true, text: 'Login' }],
  captured_at: new Date().toISOString(),
};

const goodEnvelope = JSON.stringify([
  { category: 'positive', instruction_text: 'Log in with valid credentials and verify the dashboard opens' },
  { category: 'negative', instruction_text: 'Log in with a wrong password and verify an error appears' },
]);

const dto = { inventory_id: inventory.id, locale: 'en' as const };

function chain(result: { data?: unknown; error?: unknown }) {
  const builder: Record<string, unknown> = {};
  for (const method of ['insert', 'select', 'single', 'eq', 'order', 'update']) {
    builder[method] = vi.fn().mockReturnValue(builder);
  }
  (builder as { then: unknown }).then = (resolve: (v: unknown) => unknown) => resolve(result);
  return builder;
}

function makeService(outputs: string[], dbResult: { data?: unknown; error?: unknown } = { data: [], error: null }) {
  const generate = vi.fn();
  for (const output of outputs) generate.mockResolvedValueOnce(output);
  const llm: LLMProvider = { name: 'mock', generate };
  const supabase = { from: vi.fn().mockReturnValue(chain(dbResult)) } as unknown as SupabaseClient;
  const analyzer = { findOne: vi.fn().mockResolvedValue(inventory) } as unknown as AnalyzerService;
  const projects = { findOne: vi.fn().mockResolvedValue({ id: inventory.project_id }) } as unknown as ProjectsService;
  return { service: new SuggestionsService(llm, supabase, analyzer, projects), generate };
}

describe('parseSuggestionEnvelope', () => {
  it('accepts a valid (fenced) envelope', () => {
    const result = parseSuggestionEnvelope('```json\n' + goodEnvelope + '\n```');
    expect(result.ok).toBe(true);
  });
  it('rejects an unknown category', () => {
    const result = parseSuggestionEnvelope(JSON.stringify([{ category: 'chaos', instruction_text: 'x' }]));
    expect(result.ok).toBe(false);
  });
});

describe('prompt builders', () => {
  it('requests Turkish output for locale=tr and includes the inventory', () => {
    expect(buildSystemPrompt('tr')).toContain('Turkish');
    expect(buildUserPrompt(inventory.url, inventory.elements)).toContain('#login-button');
  });
});

describe('SuggestionsService.generate', () => {
  it('persists suggestions on a valid first round', async () => {
    const { service, generate } = makeService([goodEnvelope], { data: [{ id: 's1' }], error: null });
    const result = await service.generate(inventory.project_id, dto);
    expect(result).toHaveLength(1);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('runs one correction round, then 422', async () => {
    const { service, generate } = makeService(['junk', 'still junk']);
    await expect(service.generate(inventory.project_id, dto)).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('rejects an inventory from another project without calling the LLM', async () => {
    const { service, generate } = makeService([goodEnvelope]);
    await expect(service.generate('33333333-3333-3333-3333-333333333333', dto)).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
    expect(generate).not.toHaveBeenCalled();
  });
});

describe('SuggestionsService.updateStatus', () => {
  it('maps a missing suggestion to 404', async () => {
    const { service } = makeService([], { data: null, error: { code: 'PGRST116', message: '0 rows' } });
    await expect(service.updateStatus('missing', { status: 'dismissed' })).rejects.toBeInstanceOf(NotFoundException);
  });
});
