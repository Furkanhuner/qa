import { ArgumentMetadata, BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import type { ZodSchema } from 'zod';

/**
 * Validates (and parses) request bodies against a zod schema, so downstream
 * code receives the parsed/defaulted value rather than the raw JSON body.
 *
 * Usage: `@Body(new ZodValidationPipe(CreateProjectSchema)) dto: CreateProjectDto`.
 *
 * Only body payloads are validated — other metadata types (param, query,
 * custom) are passed through unchanged since this slice only needs body
 * validation.
 */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodSchema) {}

  transform(value: unknown, metadata: ArgumentMetadata) {
    if (metadata.type !== 'body') {
      return value;
    }

    const result = this.schema.safeParse(value);
    if (!result.success) {
      const message = result.error.issues
        .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
        .join('; ');
      throw new BadRequestException({ statusCode: 400, message });
    }

    return result.data;
  }
}
