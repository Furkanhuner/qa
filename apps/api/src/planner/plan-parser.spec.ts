import { describe, expect, it } from 'vitest';
import { parsePlan, stripCodeFences } from './plan-parser';

const allowed = new Set(['#user-name', '#password', '#login-button', "[data-test='error']"]);

const validPlan = {
  type: 'ui',
  target: '{{env.base_url}}/login',
  steps: [
    { action: 'navigate', url: '{{env.base_url}}/login' },
    { action: 'fill', selector: '#user-name', value: 'invalid_user', description: 'Enter an invalid username' },
    { action: 'click', selector: '#login-button' },
    { action: 'assertVisible', selector: "[data-test='error']" },
  ],
};

describe('stripCodeFences', () => {
  it('strips ```json fences', () => {
    expect(stripCodeFences('```json\n{"a":1}\n```')).toBe('{"a":1}');
  });
  it('leaves plain JSON untouched', () => {
    expect(stripCodeFences('{"a":1}')).toBe('{"a":1}');
  });
});

describe('parsePlan', () => {
  it('accepts a valid plan (even fenced)', () => {
    const result = parsePlan('```json\n' + JSON.stringify(validPlan) + '\n```', allowed);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.plan.steps).toHaveLength(4);
  });

  it('rejects invalid JSON with a readable problem', () => {
    const result = parsePlan('not json at all', allowed);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problem).toContain('not valid JSON');
  });

  it('rejects schema violations (metadata field)', () => {
    const result = parsePlan(JSON.stringify({ ...validPlan, title: 'sneaky' }), allowed);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problem).toContain('schema validation');
  });

  it('rejects invented selectors and names them', () => {
    const plan = {
      ...validPlan,
      steps: [...validPlan.steps, { action: 'click', selector: '#made-up' }],
    };
    const result = parsePlan(JSON.stringify(plan), allowed);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problem).toContain('#made-up');
  });
});
