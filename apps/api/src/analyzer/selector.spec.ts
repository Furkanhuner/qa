import { describe, expect, it } from 'vitest';
import { elementScore, hasStrongIdentifier, implicitRole, selectorCandidates, type RawElement } from './selector';

const base: RawElement = {
  tag: 'input',
  visible: true,
  enabled: true,
  cssPath: 'html > body > div:nth-child(1) > input:nth-child(2)',
};

describe('selectorCandidates', () => {
  it('prefers #id above everything', () => {
    const el = { ...base, id: 'user-name', dataTest: 'username', name: 'user-name' };
    expect(selectorCandidates(el)[0]).toBe('#user-name');
  });

  it('falls back to attribute selector for exotic ids', () => {
    const el = { ...base, id: 'user:name' };
    expect(selectorCandidates(el)[0]).toBe('[id="user:name"]');
  });

  it('orders data-test before data-testid, data-cy, then name', () => {
    const el = { ...base, dataTest: 'a', dataTestId: 'b', dataCy: 'c', name: 'd' };
    expect(selectorCandidates(el)).toEqual([
      '[data-test="a"]',
      '[data-testid="b"]',
      '[data-cy="c"]',
      'input[name="d"]',
      base.cssPath,
    ]);
  });

  it('always ends with the structural cssPath', () => {
    const candidates = selectorCandidates(base);
    expect(candidates).toEqual([base.cssPath]);
  });

  it('escapes quotes in attribute values', () => {
    const el = { ...base, dataTest: 'say "hi"' };
    expect(selectorCandidates(el)[0]).toBe('[data-test="say \\"hi\\""]');
  });
});

describe('implicitRole', () => {
  it('maps common tags', () => {
    expect(implicitRole('a')).toBe('link');
    expect(implicitRole('button')).toBe('button');
    expect(implicitRole('select')).toBe('combobox');
    expect(implicitRole('textarea')).toBe('textbox');
    expect(implicitRole('input', 'checkbox')).toBe('checkbox');
    expect(implicitRole('input', 'submit')).toBe('button');
    expect(implicitRole('input', 'text')).toBe('textbox');
    expect(implicitRole('div')).toBeUndefined();
  });
});

describe('hasStrongIdentifier / elementScore', () => {
  it('treats id/name/data-* as strong identifiers', () => {
    expect(hasStrongIdentifier(base)).toBe(false);
    expect(hasStrongIdentifier({ ...base, id: 'x' })).toBe(true);
    expect(hasStrongIdentifier({ ...base, dataTestId: 'x' })).toBe(true);
  });

  it('ranks visible + identified elements highest', () => {
    const identifiedVisible = { ...base, id: 'x' };
    const hiddenIdentified = { ...base, id: 'x', visible: false };
    const anonymousVisible = base;
    expect(elementScore(identifiedVisible)).toBeGreaterThan(elementScore(anonymousVisible));
    expect(elementScore(anonymousVisible)).toBeGreaterThan(elementScore(hiddenIdentified));
  });
});
