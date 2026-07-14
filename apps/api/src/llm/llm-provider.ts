/**
 * The single abstraction point for AI calls (Section 2 / invariant:
 * provider-specific code must not leak into services). Everything that needs
 * an LLM injects LLM_PROVIDER and speaks this interface.
 */

export const LLM_PROVIDER = Symbol('LLM_PROVIDER');

export interface LlmGenerateOptions {
  system: string;
  prompt: string;
  maxTokens?: number;
}

export interface LLMProvider {
  /** Recorded on test_runs.provider for traceability. */
  readonly name: string;
  /** Returns the raw text completion; callers own parsing/validation. */
  generate(options: LlmGenerateOptions): Promise<string>;
}
