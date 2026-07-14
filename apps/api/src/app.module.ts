import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { validate } from './config/env.schema';
import { HealthModule } from './health/health.module';
import { SupabaseModule } from './supabase/supabase.module';
import { ProjectsModule } from './projects/projects.module';
import { EnvironmentsModule } from './environments/environments.module';
import { AnalyzerModule } from './analyzer/analyzer.module';
import { LlmModule } from './llm/llm.module';
import { PlannerModule } from './planner/planner.module';
import { TagsModule } from './tags/tags.module';
import { TestDefinitionsModule } from './tests/test-definitions.module';
import { ExecutorModule } from './executor/executor.module';
import { SuggestionsModule } from './suggestions/suggestions.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate,
    }),
    EventEmitterModule.forRoot(),
    SupabaseModule,
    HealthModule,
    ProjectsModule,
    EnvironmentsModule,
    AnalyzerModule,
    LlmModule,
    PlannerModule,
    TagsModule,
    TestDefinitionsModule,
    ExecutorModule,
    SuggestionsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
