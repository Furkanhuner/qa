/**
 * Pure selector logic for the Analyzer — no browser dependency, so the
 * priority rules are unit-testable (spec Section 3, module 1).
 *
 * The canonical selector is the ONLY value the Planner may use
 * (Section 9, invariant 1), so its stability matters more than brevity:
 * priority is #id → [data-test]/[data-testid]/[data-cy] → [name] →
 * structural CSS fallback computed in-page.
 */

/** Raw per-element data collected inside the page before selector resolution. */
export interface RawElement {
  tag: string;
  id?: string;
  name?: string;
  dataTest?: string;
  dataTestId?: string;
  dataCy?: string;
  role?: string;
  typeAttr?: string;
  placeholder?: string;
  text?: string;
  visible: boolean;
  enabled: boolean;
  /** Unique-by-construction nth-child path, computed in-page as last resort. */
  cssPath: string;
}

const SIMPLE_IDENT = /^[A-Za-z][\w-]*$/;

function attrSelector(attr: string, value: string): string {
  return `[${attr}="${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`;
}

/**
 * Ordered selector candidates, best first. The extractor picks the first one
 * that uniquely matches on the live page; `cssPath` closes the list so there
 * is always at least one candidate.
 */
export function selectorCandidates(el: RawElement): string[] {
  const candidates: string[] = [];

  if (el.id) {
    candidates.push(SIMPLE_IDENT.test(el.id) ? `#${el.id}` : attrSelector('id', el.id));
  }
  if (el.dataTest) candidates.push(attrSelector('data-test', el.dataTest));
  if (el.dataTestId) candidates.push(attrSelector('data-testid', el.dataTestId));
  if (el.dataCy) candidates.push(attrSelector('data-cy', el.dataCy));
  if (el.name) candidates.push(`${el.tag}${attrSelector('name', el.name)}`);
  candidates.push(el.cssPath);

  return candidates;
}

/** Implicit ARIA role for common tags when no explicit role attribute exists. */
export function implicitRole(tag: string, typeAttr?: string): string | undefined {
  switch (tag) {
    case 'a':
      return 'link';
    case 'button':
      return 'button';
    case 'select':
      return 'combobox';
    case 'textarea':
      return 'textbox';
    case 'input':
      switch (typeAttr) {
        case 'button':
        case 'submit':
        case 'reset':
          return 'button';
        case 'checkbox':
          return 'checkbox';
        case 'radio':
          return 'radio';
        default:
          return 'textbox';
      }
    default:
      return undefined;
  }
}

/** Strong identifiers justify keeping a hidden-but-present element in the inventory. */
export function hasStrongIdentifier(el: RawElement): boolean {
  return Boolean(el.id || el.name || el.dataTest || el.dataTestId || el.dataCy);
}

/**
 * Ranking used when the inventory exceeds the cap: visible + identified
 * elements are the ones the Planner actually needs.
 */
export function elementScore(el: RawElement): number {
  let score = 0;
  if (el.visible) score += 2;
  if (hasStrongIdentifier(el)) score += 1;
  return score;
}
