/**
 * Pure template helpers for the `{{...}}` variable syntax used in Plan JSON
 * (Section 5). No I/O — these operate on plain strings so they can run on
 * plan JSON stringified values, log lines, or SSE payloads alike.
 *
 * Forms:
 *   {{env.base_url}}        -> scope "env",         key "base_url"
 *   {{auth-login.token}}    -> scope "auth-login",   key "token"
 *   {{token}}                -> scope "self",         key "token"
 */

const TEMPLATE_REF_PATTERN = /\{\{\s*([a-zA-Z0-9_-]+)(?:\.([a-zA-Z0-9_-]+))?\s*\}\}/g;

export const SELF_SCOPE = "self";

export interface TemplateRef {
  /** The full matched token, e.g. "{{env.base_url}}". */
  raw: string;
  /** "env", a testKey (e.g. "auth-login"), or "self" for bare {{token}} refs. */
  scope: string;
  key: string;
}

/**
 * Finds every `{{...}}` reference in `text` and parses it into scope/key.
 */
export function extractTemplateRefs(text: string): TemplateRef[] {
  const refs: TemplateRef[] = [];
  for (const match of text.matchAll(TEMPLATE_REF_PATTERN)) {
    const [raw, first, second] = match;
    if (second !== undefined) {
      refs.push({ raw, scope: first, key: second });
    } else {
      refs.push({ raw, scope: SELF_SCOPE, key: first });
    }
  }
  return refs;
}

/**
 * Replaces every `{{...}}` reference in `text` using `resolver(scope, key)`.
 * References the resolver cannot resolve (returns undefined) are left
 * intact — callers decide whether an unresolved reference is an error.
 */
export function resolveTemplates(
  text: string,
  resolver: (scope: string, key: string) => string | undefined,
): string {
  return text.replace(TEMPLATE_REF_PATTERN, (raw, first: string, second?: string) => {
    const scope = second !== undefined ? first : SELF_SCOPE;
    const key = second !== undefined ? second : first;
    const resolved = resolver(scope, key);
    return resolved !== undefined ? resolved : raw;
  });
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Replaces every occurrence of each secret value in `text` with `***`.
 * Values shorter than 3 characters are ignored to avoid masking unrelated
 * short substrings across the whole text. Longer secrets are masked first
 * so a short secret can't fragment a longer one it happens to be a
 * substring of.
 */
export function maskSecrets(text: string, secretValues: string[]): string {
  const safeValues = secretValues
    .filter((value) => value.length >= 3)
    .sort((a, b) => b.length - a.length);

  return safeValues.reduce((masked, value) => {
    const pattern = new RegExp(escapeRegExp(value), "g");
    return masked.replace(pattern, "***");
  }, text);
}
