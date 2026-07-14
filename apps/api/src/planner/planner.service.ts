import { Inject, Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import type { GeneratePlanRequestDto, UiPlan } from '@qratix/shared';
import { LLM_PROVIDER, type LLMProvider } from '../llm/llm-provider';
import { AnalyzerService } from '../analyzer/analyzer.service';
import { buildCorrectionPrompt, buildSystemPrompt, buildUserPrompt } from './prompt';
import { parsePlan } from './plan-parser';

export interface GeneratedPlan {
  plan: UiPlan;
  provider: string;
  inventory_id: string;
}

@Injectable()
export class PlannerService {
  private readonly logger = new Logger(PlannerService.name);

  constructor(
    @Inject(LLM_PROVIDER) private readonly llm: LLMProvider,
    private readonly analyzer: AnalyzerService,
  ) {}

  /**
   * instruction + inventory → zod-validated plan. On validation failure the
   * model gets exactly ONE correction round (spec Section 3, module 2);
   * a second failure surfaces as 422 to the user.
   */
  async generatePlan(projectId: string, dto: GeneratePlanRequestDto): Promise<GeneratedPlan> {
    const inventory = await this.analyzer.findOne(dto.inventory_id);
    if (inventory.project_id !== projectId) {
      throw new UnprocessableEntityException('Inventory does not belong to this project');
    }

    const allowedSelectors = new Set(inventory.elements.map((el) => el.selector));
    const system = buildSystemPrompt(dto.locale);
    const userPrompt = buildUserPrompt(dto.instruction, inventory.url, inventory.elements);

    const firstOutput = await this.llm.generate({ system, prompt: userPrompt });
    const firstResult = parsePlan(firstOutput, allowedSelectors);
    if (firstResult.ok) {
      return { plan: firstResult.plan, provider: this.llm.name, inventory_id: inventory.id };
    }

    this.logger.warn(`plan rejected (${firstResult.problem}); running correction round`);
    const correctionPrompt = `${userPrompt}\n\n${buildCorrectionPrompt(firstOutput, firstResult.problem)}`;
    const secondOutput = await this.llm.generate({ system, prompt: correctionPrompt });
    const secondResult = parsePlan(secondOutput, allowedSelectors);
    if (secondResult.ok) {
      return { plan: secondResult.plan, provider: this.llm.name, inventory_id: inventory.id };
    }

    throw new UnprocessableEntityException(
      `The AI could not produce a valid plan after a correction round: ${secondResult.problem}`,
    );
  }
}
