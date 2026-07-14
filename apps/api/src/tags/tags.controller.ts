import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CreateTagSchema, UpdateTagSchema, type CreateTagDto, type UpdateTagDto } from '@qratix/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { TagsService } from './tags.service';

@Controller()
export class TagsController {
  constructor(private readonly tags: TagsService) {}

  @Post('projects/:projectId/tags')
  create(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body(new ZodValidationPipe(CreateTagSchema)) dto: CreateTagDto,
  ) {
    return this.tags.create(projectId, dto);
  }

  @Get('projects/:projectId/tags')
  list(@Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.tags.findAllForProject(projectId);
  }

  @Patch('tags/:id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(UpdateTagSchema)) dto: UpdateTagDto) {
    return this.tags.update(id, dto);
  }

  @Delete('tags/:id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.tags.remove(id);
  }
}
