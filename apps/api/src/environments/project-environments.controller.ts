import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CreateEnvironmentSchema } from '@qratix/shared';
import type { CreateEnvironmentDto, Environment } from '@qratix/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { EnvironmentsService } from './environments.service';

@Controller('projects/:projectId/environments')
export class ProjectEnvironmentsController {
  constructor(private readonly environmentsService: EnvironmentsService) {}

  @Post()
  create(
    @Param('projectId') projectId: string,
    @Body(new ZodValidationPipe(CreateEnvironmentSchema)) dto: CreateEnvironmentDto,
  ): Promise<Environment> {
    return this.environmentsService.create(projectId, dto);
  }

  @Get()
  findAll(@Param('projectId') projectId: string): Promise<Environment[]> {
    return this.environmentsService.findAllForProject(projectId);
  }
}
