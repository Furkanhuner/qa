import type { EnvironmentVariables } from '@qratix/shared';

/**
 * Invariant 9.6: secret environment variable values are never returned to
 * the client once stored. Any GET/list response (and, since PATCH echoes
 * back the updated row, the PATCH response too) must run its `variables`
 * through this function before leaving the service layer.
 *
 * The masked sentinel is the literal string '***'. This is also the other
 * half of the round-trip contract used by `EnvironmentsService.update()`:
 * a client that does GET -> edit non-secret fields -> PATCH will send
 * '***' back for secrets it never saw unmasked, and `update()` recognizes
 * that sentinel and substitutes the real stored value back in before
 * persisting, so a naive round-trip can never overwrite a secret with the
 * literal string '***'.
 */
export function maskVariables(variables: EnvironmentVariables): EnvironmentVariables {
  const masked: EnvironmentVariables = {};

  for (const [key, variable] of Object.entries(variables)) {
    masked[key] = variable.secret ? { value: '***', secret: true } : variable;
  }

  return masked;
}
