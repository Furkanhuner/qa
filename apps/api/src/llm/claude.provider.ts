import Anthropic from '@anthropic-ai/sdk';
import { Logger } from '@nestjs/common';
import type { LLMProvider, LlmGenerateOptions } from './llm-provider';

const DEFAULT_MAX_TOKENS = 4096;

export class ClaudeProvider implements LLMProvider {
  readonly name: string;
  private readonly logger = new Logger(ClaudeProvider.name);
  private readonly client: Anthropic;

  constructor(apiKey: string, private readonly model: string) {
    this.client = new Anthropic({ apiKey });
    this.name = `claude:${model}`;
  }

  async generate(options: LlmGenerateOptions): Promise<string> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: options.maxTokens ?? DEFAULT_MAX_TOKENS,
      system: options.system,
      messages: [{ role: 'user', content: options.prompt }],
    });

    const text = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('');

    this.logger.debug(`generate: ${response.usage.input_tokens}in/${response.usage.output_tokens}out tokens`);
    return text;
  }
}
