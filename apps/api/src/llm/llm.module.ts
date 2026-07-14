import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema';
import { ClaudeProvider } from './claude.provider';
import { LLM_PROVIDER, type LLMProvider } from './llm-provider';

/**
 * Global so Planner / Suggestion / Reporter / Healer modules all share one
 * provider instance. OllamaProvider is a Phase 3 addition — the env enum
 * already allows it, so selecting it before it exists is a boot-time error
 * rather than a silent fallback.
 */
@Global()
@Module({
  providers: [
    {
      provide: LLM_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): LLMProvider => {
        const provider = config.get('LLM_PROVIDER', { infer: true });
        if (provider === 'ollama') {
          throw new Error('LLM_PROVIDER=ollama is not implemented yet (Phase 3); use claude');
        }
        return new ClaudeProvider(
          config.get('ANTHROPIC_API_KEY', { infer: true }),
          config.get('LLM_MODEL', { infer: true }),
        );
      },
    },
  ],
  exports: [LLM_PROVIDER],
})
export class LlmModule {}
