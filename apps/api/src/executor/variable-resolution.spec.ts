import { describe, expect, it } from 'vitest';
import { maskSecrets } from '@qratix/shared';
import type { Environment, Project } from '@qratix/shared';
import { buildResolutionContext, resolveText, UnresolvableVariableError, validatePlanRefs } from './variable-resolution';

const NOW = '2026-07-13T00:00:00.000Z';

const project: Project = {
  id: 'proj-1',
  name: 'Demo',
  base_url: 'https://example.test',
  openapi_source: null,
  created_at: NOW,
};

function environmentWith(variables: Environment['variables']): Environment {
  return {
    id: 'env-1',
    project_id: 'proj-1',
    name: 'default',
    base_url_override: null,
    variables,
    created_at: NOW,
  };
}

describe('buildResolutionContext / resolveText', () => {
  it('resolves {{env.base_url}} and {{env.PASSWORD}}', () => {
    const environment = environmentWith({ PASSWORD: { value: 'hunter2', secret: true } });
    const ctx = buildResolutionContext(project, environment);

    expect(resolveText('{{env.base_url}}/login', ctx)).toBe('https://example.test/login');
    expect(resolveText('pw={{env.PASSWORD}}', ctx)).toBe('pw=hunter2');
  });

  it('prefers environment.base_url_override over project.base_url', () => {
    const environment = { ...environmentWith({}), base_url_override: 'https://staging.test' };
    const ctx = buildResolutionContext(project, environment);
    expect(resolveText('{{env.base_url}}', ctx)).toBe('https://staging.test');
  });
});

describe('validatePlanRefs', () => {
  it('accepts a plan whose refs all resolve', () => {
    const environment = environmentWith({ PASSWORD: { value: 'hunter2', secret: true } });
    const ctx = buildResolutionContext(project, environment);
    const plan = {
      type: 'ui' as const,
      target: '{{env.base_url}}/login',
      steps: [
        { action: 'navigate' as const, url: '{{env.base_url}}/login' },
        { action: 'fill' as const, selector: '#password', value: '{{env.PASSWORD}}' },
      ],
    };

    expect(() => validatePlanRefs(plan, ctx)).not.toThrow();
  });

  it('rejects an unknown reference before any execution', () => {
    const environment = environmentWith({});
    const ctx = buildResolutionContext(project, environment);
    const plan = {
      type: 'ui' as const,
      target: '{{env.base_url}}',
      steps: [{ action: 'navigate' as const, url: '{{env.NOT_DEFINED}}' }],
    };

    expect(() => validatePlanRefs(plan, ctx)).toThrow(UnresolvableVariableError);
  });

  it('rejects a suite-scoped {{testKey.var}} reference (no suite-run context for a single-test run)', () => {
    const environment = environmentWith({});
    const ctx = buildResolutionContext(project, environment);
    const plan = {
      type: 'ui' as const,
      target: 'x',
      steps: [{ action: 'assertText' as const, selector: '#out', text: '{{auth-login.token}}' }],
    };

    expect(() => validatePlanRefs(plan, ctx)).toThrow(UnresolvableVariableError);
  });
});

describe('secret masking', () => {
  it('masks secret values in a simulated error string', () => {
    const environment = environmentWith({ PASSWORD: { value: 'hunter2-secret', secret: true } });
    const ctx = buildResolutionContext(project, environment);

    const simulatedError = `login failed: password "${ctx.variables.PASSWORD}" was rejected`;
    const masked = maskSecrets(simulatedError, ctx.secretValues);

    expect(masked).not.toContain('hunter2-secret');
    expect(masked).toContain('***');
  });
});
