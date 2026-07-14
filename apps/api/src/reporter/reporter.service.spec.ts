import { describe, expect, it, vi } from 'vitest';
import type { LLMProvider } from '../llm/llm-provider';
import type { RunsService } from '../executor/runs.service';
import { ReporterService } from './reporter.service';
import type { ReporterContext } from './prompt';

const ctx: ReporterContext = {
  title: 'Login works',
  instruction: 'log in as a normal user',
  status: 'passed',
  attempts: 1,
  steps: [{ index: 0, action: 'navigate', selectorOrUrl: 'https://example.test', status: 'passed', durationMs: 10 }],
  locale: 'en',
};

function makeService(generateImpl: () => Promise<string>) {
  const generate = vi.fn().mockImplementation(generateImpl);
  const llm: LLMProvider = { name: 'mock', generate };
  const updateAiSummary = vi.fn().mockResolvedValue(undefined);
  const runs = { updateAiSummary } as unknown as RunsService;
  return { service: new ReporterService(llm, runs), generate, updateAiSummary };
}

describe('ReporterService.reportRun', () => {
  it('writes the trimmed LLM output to ai_summary on success', async () => {
    const { service, updateAiSummary } = makeService(async () => '  The login flow completed successfully.  ');

    await service.reportRun('run-1', ctx);

    expect(updateAiSummary).toHaveBeenCalledWith('run-1', 'The login flow completed successfully.');
  });

  it('swallows an LLM failure: does not throw and never writes ai_summary', async () => {
    const { service, updateAiSummary } = makeService(async () => {
      throw new Error('LLM provider unavailable');
    });

    await expect(service.reportRun('run-1', ctx)).resolves.toBeUndefined();
    expect(updateAiSummary).not.toHaveBeenCalled();
  });

  it('swallows a DB write failure: does not throw', async () => {
    const generate = vi.fn().mockResolvedValue('a fine summary');
    const llm: LLMProvider = { name: 'mock', generate };
    const updateAiSummary = vi.fn().mockRejectedValue(new Error('db down'));
    const runs = { updateAiSummary } as unknown as RunsService;
    const service = new ReporterService(llm, runs);

    await expect(service.reportRun('run-1', ctx)).resolves.toBeUndefined();
  });

  it('does not write ai_summary when the model returns an empty string', async () => {
    const { service, updateAiSummary } = makeService(async () => '   ');

    await service.reportRun('run-1', ctx);

    expect(updateAiSummary).not.toHaveBeenCalled();
  });
});
