import { Inject, Injectable, Logger } from '@nestjs/common';
import { LLM_PROVIDER, type LLMProvider } from '../llm/llm-provider';
import { RunsService } from '../executor/runs.service';
import { buildSystemPrompt, buildUserPrompt, type ReporterContext } from './prompt';

/**
 * Reporter (Section 3, module 7): generates a short AI interpretation of a
 * finished run and writes it to test_runs.ai_summary.
 *
 * Invariant: reporter failures must NEVER break a run. reportRun() catches
 * everything (LLM errors, write errors) itself, logs, and leaves
 * ai_summary null — callers do not need to (and should not) wrap this in
 * their own try/catch.
 */
@Injectable()
export class ReporterService {
  private readonly logger = new Logger(ReporterService.name);

  constructor(
    @Inject(LLM_PROVIDER) private readonly llm: LLMProvider,
    private readonly runs: RunsService,
  ) {}

  async reportRun(runId: string, ctx: ReporterContext): Promise<void> {
    try {
      const system = buildSystemPrompt(ctx.locale);
      const prompt = buildUserPrompt(ctx);
      const output = await this.llm.generate({ system, prompt });
      const summary = output.trim();
      if (summary.length === 0) {
        this.logger.warn(`reporter produced an empty summary for run ${runId}; leaving ai_summary null`);
        return;
      }
      await this.runs.updateAiSummary(runId, summary);
    } catch (err) {
      this.logger.error(`reporter failed for run ${runId}: ${(err as Error).message}`);
    }
  }
}
