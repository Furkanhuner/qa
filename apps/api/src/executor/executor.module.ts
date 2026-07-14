import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { TestDefinitionsModule } from '../tests/test-definitions.module';
import { ArtifactsService } from './artifacts.service';
import { ExecutorController } from './executor.controller';
import { ExecutorService } from './executor.service';
import { RunQueueService } from './run-queue.service';
import { RunsService } from './runs.service';

@Module({
  imports: [ProjectsModule, TestDefinitionsModule],
  controllers: [ExecutorController],
  providers: [ExecutorService, RunsService, ArtifactsService, RunQueueService],
  exports: [ExecutorService],
})
export class ExecutorModule {}
