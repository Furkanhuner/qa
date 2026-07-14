import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  GenerateSuggestionsRequestSchema,
  ImproveInstructionRequestSchema,
  SuggestionStatusSchema,
  UpdateSuggestionStatusSchema,
  type GenerateSuggestionsRequestDto,
  type ImproveInstructionRequestDto,
  type SuggestionStatus,
  type UpdateSuggestionStatusDto,
} from '@qratix/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { SuggestionsService } from './suggestions.service';

@Controller()
export class SuggestionsController {
  constructor(private readonly suggestions: SuggestionsService) {}

  @Post('projects/:projectId/suggestions/generate')
  generate(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body(new ZodValidationPipe(GenerateSuggestionsRequestSchema)) dto: GenerateSuggestionsRequestDto,
  ) {
    return this.suggestions.generate(projectId, dto);
  }

  @Get('projects/:projectId/suggestions')
  list(@Param('projectId', ParseUUIDPipe) projectId: string, @Query('status') status?: string) {
    const parsedStatus = this.parseStatus(status);
    return this.suggestions.listForProject(projectId, parsedStatus);
  }

  @Patch('suggestions/:id')
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateSuggestionStatusSchema)) dto: UpdateSuggestionStatusDto,
  ) {
    return this.suggestions.updateStatus(id, dto);
  }

  @Post('projects/:projectId/instruction/improve')
  improveInstruction(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body(new ZodValidationPipe(ImproveInstructionRequestSchema)) dto: ImproveInstructionRequestDto,
  ) {
    return this.suggestions.improveInstruction(projectId, dto);
  }

  private parseStatus(status?: string): SuggestionStatus | undefined {
    if (!status) return undefined;
    const parsed = SuggestionStatusSchema.safeParse(status);
    if (!parsed.success) {
      throw new BadRequestException(`Invalid status filter: ${status}`);
    }
    return parsed.data;
  }
}
