import { Body, Controller, Delete, Get, HttpCode, Param, Patch } from '@nestjs/common';
import { UpdateEnvironmentSchema } from '@qratix/shared';
import type { Environment, UpdateEnvironmentDto } from '@qratix/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { EnvironmentsService } from './environments.service';

@Controller('environments')
export class EnvironmentsController {
  constructor(private readonly environmentsService: EnvironmentsService) {}

  @Get(':id')
  findOne(@Param('id') id: string): Promise<Environment> {
    return this.environmentsService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateEnvironmentSchema)) dto: UpdateEnvironmentDto,
  ): Promise<Environment> {
    return this.environmentsService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string): Promise<void> {
    return this.environmentsService.remove(id);
  }
}
