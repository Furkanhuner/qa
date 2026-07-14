import { extractTemplateRefs, resolveTemplates } from '@qratix/shared';
import type { Environment, Project, UiPlan, UiStep } from '@qratix/shared';

/**
 * Runtime variable resolution (Section 5). `POST /tests/:id/run` starts a
 * single test with no suite-run context, so only the `{{env.*}}` scope can
 * ever resolve here — `{{testKey.var}}` and bare `{{token}}` (self-scope
 * extract) references are suite/API-plan concepts (Phase 2) and are always
 * treated as unresolvable by this UI executor.
 *
 * Resolution is in-memory only: nothing here ever mutates or persists the
 * plan template (Section 5's secret rule / invariant 9.6).
 */

export class UnresolvableVariableError extends Error {}

export interface ResolutionContext {
  baseUrl: string;
  variables: Record<string, string>;
  /** Values of variables marked secret:true — feed these into maskSecrets() before anything is persisted or streamed. */
  secretValues: string[];
}

export function buildResolutionContext(project: Project, environment: Environment): ResolutionContext {
  const baseUrl = environment.base_url_override ?? project.base_url;
  const variables: Record<string, string> = {};
  const secretValues: string[] = [];

  for (const [name, variable] of Object.entries(environment.variables)) {
    variables[name] = variable.value;
    if (variable.secret) {
      secretValues.push(variable.value);
    }
  }

  return { baseUrl, variables, secretValues };
}

function resolveOne(scope: string, key: string, ctx: ResolutionContext): string | undefined {
  if (scope !== 'env') {
    // {{testKey.var}} / bare {{token}} — no suite-run or extract context for a single-test run.
    return undefined;
  }
  if (key === 'base_url') {
    return ctx.baseUrl;
  }
  return ctx.variables[key];
}

function stepStringFields(step: UiStep): string[] {
  switch (step.action) {
    case 'navigate':
      return [step.url];
    case 'fill':
      return [step.selector, step.value];
    case 'click':
      return [step.selector];
    case 'select':
      return [step.selector, step.value];
    case 'hover':
      return [step.selector];
    case 'waitFor':
      return [step.selector];
    case 'assertVisible':
      return [step.selector];
    case 'assertText':
      return [step.selector, step.text];
    case 'assertUrl':
      return [step.url];
  }
}

/**
 * Validates every `{{...}}` reference in the plan resolves against `ctx`
 * BEFORE any browser is launched. Throws UnresolvableVariableError on the
 * first bad reference so the run is rejected up front rather than partway
 * through execution.
 */
export function validatePlanRefs(plan: UiPlan, ctx: ResolutionContext): void {
  const allStrings = [plan.target, ...plan.steps.flatMap(stepStringFields)];

  for (const text of allStrings) {
    for (const ref of extractTemplateRefs(text)) {
      if (resolveOne(ref.scope, ref.key, ctx) === undefined) {
        throw new UnresolvableVariableError(
          `Unresolvable variable reference "${ref.raw}": only {{env.*}} references are supported for a single-test run.`,
        );
      }
    }
  }
}

export function resolveText(text: string, ctx: ResolutionContext): string {
  return resolveTemplates(text, (scope, key) => resolveOne(scope, key, ctx));
}

/**
 * Returns a copy of `step` with its action-relevant string fields resolved
 * against `ctx`. The caller must never persist the resolved copy in place
 * of the original template.
 */
export function resolveStep(step: UiStep, ctx: ResolutionContext): UiStep {
  switch (step.action) {
    case 'navigate':
      return { ...step, url: resolveText(step.url, ctx) };
    case 'fill':
      return { ...step, selector: resolveText(step.selector, ctx), value: resolveText(step.value, ctx) };
    case 'click':
      return { ...step, selector: resolveText(step.selector, ctx) };
    case 'select':
      return { ...step, selector: resolveText(step.selector, ctx), value: resolveText(step.value, ctx) };
    case 'hover':
      return { ...step, selector: resolveText(step.selector, ctx) };
    case 'waitFor':
      return { ...step, selector: resolveText(step.selector, ctx) };
    case 'assertVisible':
      return { ...step, selector: resolveText(step.selector, ctx) };
    case 'assertText':
      return { ...step, selector: resolveText(step.selector, ctx), text: resolveText(step.text, ctx) };
    case 'assertUrl':
      return { ...step, url: resolveText(step.url, ctx) };
  }
}
