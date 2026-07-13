import { z } from 'zod';

/**
 * Backend process environment (infra config, not a domain schema — this is
 * intentionally local to apps/api rather than living in packages/shared;
 * see ai-test-platform-plan.md Section 7.3 for the exhaustive variable list).
 */
export const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive(),
  WEB_ORIGIN: z.string().url(),
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  ANTHROPIC_API_KEY: z.string().min(1),
  LLM_PROVIDER: z.enum(['claude', 'ollama']).default('claude'),
  LLM_MODEL: z.string().default('claude-sonnet-4-6'),
  OLLAMA_BASE_URL: z.string().optional(),
  ARTIFACT_RETENTION_RUNS: z.coerce.number().int().positive().default(30),
  SCREENSHOT_MODE: z.enum(['all', 'fail-only']).default('all'),
});

export type Env = z.infer<typeof EnvSchema>;

/**
 * `@nestjs/config`'s `validate` hook. Runs at boot (during
 * `NestFactory.create`), before any request is served — so a misconfigured
 * deployment fails fast with a readable message instead of booting into a
 * broken state.
 */
export function validate(config: Record<string, unknown>): Env {
  const result = EnvSchema.safeParse(config);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return result.data;
}
