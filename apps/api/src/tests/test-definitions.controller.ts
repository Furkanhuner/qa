import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import {
  CreateTestDefinitionSchema,
  SetTestTagsSchema,
  UpdateTestDefinitionSchema,
  type CreateTestDefinitionDto,
  type SetTestTagsDto,
  type UpdateTestDefinitionDto,
} from '@qratix/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TestDefinitionsService } from './test-definitions.service';

@Controller()
export class TestDefinitionsController {
  constructor(private readonly tests: TestDefinitionsService) {}

  @Post('projects/:projectId/tests')
  create(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body(new ZodValidationPipe(CreateTestDefinitionSchema)) dto: CreateTestDefinitionDto,
  ) {
    return this.tests.create(projectId, dto);
  }

  @Get('projects/:projectId/tests')
  list(@Param('projectId', ParseUUIDPipe) projectId: string, @Query('tag') tagId?: string) {
    return this.tests.findAllForProject(projectId, tagId || undefined);
  }

  @Get('tests/:id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.tests.findOne(id);
  }

  @Patch('tests/:id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateTestDefinitionSchema)) dto: UpdateTestDefinitionDto,
  ) {
    return this.tests.update(id, dto);
  }

  @Delete('tests/:id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.tests.remove(id);
  }

  @Put('tests/:id/tags')
  setTags(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(SetTestTagsSchema)) dto: SetTestTagsDto,
  ) {
    return this.tests.setTags(id, dto.tag_ids);
  }
}
