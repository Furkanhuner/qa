import { describe, expect, it, vi } from 'vitest';
import { UnprocessableEntityException } from '@nestjs/common';
import { PlannerService } from './planner.service';
import type { AnalyzerService } from '../analyzer/analyzer.service';
import type { LLMProvider } from '../llm/llm-provider';

const inventory = {
  id: '11111111-1111-1111-1111-111111111111',
  project_id: '22222222-2222-2222-2222-222222222222',
  url: 'https://example.test/login',
  elements: [
    { selector: '#user-name', visible: true, enabled: true },
    { selector: '#login-button', visible: true, enabled: true },
  ],
  captured_at: new Date().toISOString(),
};

const goodPlan = JSON.stringify({
  type: 'ui',
  target: 'https://example.test/login',
  steps: [
    { action: 'navigate', url: 'https://example.test/login' },
    { action: 'fill', selector: '#user-name', value: 'x' },
    { action: 'click', selector: '#login-button' },
  ],
});

const dto = {
  instruction: 'try logging in',
  inventory_id: inventory.id,
  locale: 'en' as const,
};

function makeService(outputs: string[]) {
  const generate = vi.fn();
  for (const output of outputs) generate.mockResolvedValueOnce(output);
  const llm: LLMProvider = { name: 'mock', generate };
  const analyzer = { findOne: vi.fn().mockResolvedValue(inventory) } as unknown as AnalyzerService;
  return { service: new PlannerService(llm, analyzer), generate };
}

describe('PlannerService', () => {
  it('returns a validated plan on the first round', async () => {
    const { service, generate } = makeService([goodPlan]);
    const result = await service.generatePlan(inventory.project_id, dto);
    expect(result.plan.steps).toHaveLength(3);
    expect(result.provider).toBe('mock');
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('runs exactly one correction round on zod rejection, then succeeds', async () => {
    const { service, generate } = makeService(['{"broken": true}', goodPlan]);
    const result = await service.generatePlan(inventory.project_id, dto);
    expect(result.plan.steps).toHaveLength(3);
    expect(generate).toHaveBeenCalledTimes(2);
    // Correction prompt must carry the problem back to the model.
    expect(generate.mock.calls[1][0].prompt).toContain('rejected');
  });

  it('throws 422 when the correction round also fails', async () => {
    const { service, generate } = makeService(['nope', 'still nope']);
    await expect(service.generatePlan(inventory.project_id, dto)).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('rejects an inventory belonging to a different project', async () => {
    const { service, generate } = makeService([goodPlan]);
    await expect(service.generatePlan('33333333-3333-3333-3333-333333333333', dto)).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
    expect(generate).not.toHaveBeenCalled();
  });
});
