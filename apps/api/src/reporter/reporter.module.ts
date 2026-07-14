import { Module } from '@nestjs/common';
import { RunsService } from '../executor/runs.service';
import { ReporterService } from './reporter.service';

/**
 * RunsService is re-provided here rather than imported from ExecutorModule
 * to avoid a circular module dependency: ExecutorModule imports
 * ReporterModule so ExecutorService can invoke ReporterService after
 * finishing a run. RunsService is a stateless wrapper around the (global)
 * Supabase client, so a second DI-managed instance is harmless.
 */
@Module({
  providers: [ReporterService, RunsService],
  exports: [ReporterService],
})
export class ReporterModule {}
