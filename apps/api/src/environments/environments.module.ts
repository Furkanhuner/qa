import { Module } from '@nestjs/common';
import { EnvironmentsController } from './environments.controller';
import { ProjectEnvironmentsController } from './project-environments.controller';
import { EnvironmentsService } from './environments.service';

@Module({
  controllers: [ProjectEnvironmentsController, EnvironmentsController],
  providers: [EnvironmentsService],
  exports: [EnvironmentsService],
})
export class EnvironmentsModule {}
