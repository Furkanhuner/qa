import { describe, expect, it } from 'vitest';
import { validate } from './env.schema';

const VALID_ENV = {
  PORT: '3001',
  WEB_ORIGIN: 'http://localhost:3000',
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'a'.repeat(40),
  ANTHROPIC_API_KEY: 'sk-ant-test',
  LLM_PROVIDER: 'claude',
};

describe('validate (env.schema)', () => {
  it('accepts a fully-specified valid environment', () => {
    const env = validate(VALID_ENV);
    expect(env.PORT).toBe(3001);
    expect(env.LLM_MODEL).toBe('claude-sonnet-4-6');
    expect(env.ARTIFACT_RETENTION_RUNS).toBe(30);
    expect(env.SCREENSHOT_MODE).toBe('all');
  });

  it('rejects a missing SUPABASE_URL', () => {
    const { SUPABASE_URL: _omit, ...rest } = VALID_ENV;
    expect(() => validate(rest)).toThrow(/SUPABASE_URL/);
  });

  it('rejects a missing SUPABASE_SERVICE_ROLE_KEY', () => {
    const { SUPABASE_SERVICE_ROLE_KEY: _omit, ...rest } = VALID_ENV;
    expect(() => validate(rest)).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it('rejects an invalid LLM_PROVIDER', () => {
    expect(() => validate({ ...VALID_ENV, LLM_PROVIDER: 'gpt' })).toThrow(/LLM_PROVIDER/);
  });

  it('coerces ARTIFACT_RETENTION_RUNS to a number', () => {
    const env = validate({ ...VALID_ENV, ARTIFACT_RETENTION_RUNS: '15' });
    expect(env.ARTIFACT_RETENTION_RUNS).toBe(15);
  });
});
