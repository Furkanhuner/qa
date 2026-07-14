import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { AnalyzeRequestSchema, type AnalyzeRequestDto } from '@qratix/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AnalyzerService } from './analyzer.service';

@Controller()
export class AnalyzerController {
  constructor(private readonly analyzer: AnalyzerService) {}

  @Post('projects/:projectId/analyze')
  analyze(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body(new ZodValidationPipe(AnalyzeRequestSchema)) dto: AnalyzeRequestDto,
  ) {
    return this.analyzer.analyze(projectId, dto);
  }

  @Get('projects/:projectId/inventories')
  list(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.analyzer.listForProject(projectId);
  }

  @Get('inventories/:id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.analyzer.findOne(id);
  }
}
