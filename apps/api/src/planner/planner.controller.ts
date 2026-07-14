import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { GeneratePlanRequestSchema, type GeneratePlanRequestDto } from '@qratix/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PlannerService } from './planner.service';

@Controller()
export class PlannerController {
  constructor(private readonly planner: PlannerService) {}

  @Post('projects/:projectId/plan')
  generate(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body(new ZodValidationPipe(GeneratePlanRequestSchema)) dto: GeneratePlanRequestDto,
  ) {
    return this.planner.generatePlan(projectId, dto);
  }
}
