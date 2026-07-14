import { Inject, Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  GenerateSuggestionsRequestDto,
  ImproveInstructionRequestDto,
  Suggestion,
  SuggestionStatus,
  UpdateSuggestionStatusDto,
} from '@qratix/shared';
import { LLM_PROVIDER, type LLMProvider } from '../llm/llm-provider';
import { AnalyzerService } from '../analyzer/analyzer.service';
import { ProjectsService } from '../projects/projects.service';
import { SUPABASE_CLIENT } from '../supabase/supabase.module';
import { mapSupabaseError } from '../common/supabase-error';
import {
  buildCorrectionPrompt,
  buildImproveSystemPrompt,
  buildImproveUserPrompt,
  buildSystemPrompt,
  buildUserPrompt,
} from './prompt';
import { parseSuggestionEnvelope } from './envelope-parser';

@Injectable()
export class SuggestionsService {
  private readonly logger = new Logger(SuggestionsService.name);

  constructor(
    @Inject(LLM_PROVIDER) private readonly llm: LLMProvider,
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly analyzer: AnalyzerService,
    private readonly projects: ProjectsService,
  ) {}

  /**
   * inventory → zod-validated envelope of categorized suggestions (Section 3,
   * module 3). On validation failure the model gets exactly ONE correction
   * round (same policy as the Planner); a second failure surfaces as 422.
   */
  async generate(projectId: string, dto: GenerateSuggestionsRequestDto): Promise<Suggestion[]> {
    const inventory = await this.analyzer.findOne(dto.inventory_id);
    if (inventory.project_id !== projectId) {
      throw new UnprocessableEntityException('Inventory does not belong to this project');
    }

    const system = buildSystemPrompt(dto.locale);
    const userPrompt = buildUserPrompt(inventory.url, inventory.elements);

    const firstOutput = await this.llm.generate({ system, prompt: userPrompt });
    let result = parseSuggestionEnvelope(firstOutput);

    if (!result.ok) {
      this.logger.warn(`suggestion envelope rejected (${result.problem}); running correction round`);
      const correctionPrompt = `${userPrompt}\n\n${buildCorrectionPrompt(firstOutput, result.problem)}`;
      const secondOutput = await this.llm.generate({ system, prompt: correctionPrompt });
      result = parseSuggestionEnvelope(secondOutput);
    }

    if (!result.ok) {
      throw new UnprocessableEntityException(
        `The AI could not produce valid suggestions after a correction round: ${result.problem}`,
      );
    }

    const rows = result.items.map((item) => ({
      project_id: projectId,
      source: 'page' as const,
      category: item.category,
      instruction_text: item.instruction_text,
      status: 'new' as const,
    }));

    const { data, error } = await this.supabase.from('suggestions').insert(rows).select();
    if (error) {
      mapSupabaseError(error, undefined);
    }
    return data as Suggestion[];
  }

  async listForProject(projectId: string, status?: SuggestionStatus): Promise<Suggestion[]> {
    let query = this.supabase.from('suggestions').select('*').eq('project_id', projectId);
    if (status) {
      query = query.eq('status', status);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) {
      mapSupabaseError(error, undefined);
    }
    return data as Suggestion[];
  }

  async updateStatus(id: string, dto: UpdateSuggestionStatusDto): Promise<Suggestion> {
    const { data, error } = await this.supabase
      .from('suggestions')
      .update({ status: dto.status })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      mapSupabaseError(error, 'Suggestion not found');
    }
    return data as Suggestion;
  }

  /** Rewrites a vague instruction into a precise, testable one. No persistence. */
  async improveInstruction(projectId: string, dto: ImproveInstructionRequestDto): Promise<{ improved: string }> {
    await this.projects.findOne(projectId); // 404 for unknown projects

    const system = buildImproveSystemPrompt(dto.locale);
    const userPrompt = buildImproveUserPrompt(dto.instruction);
    const output = await this.llm.generate({ system, prompt: userPrompt });

    return { improved: output.trim() };
  }
}
