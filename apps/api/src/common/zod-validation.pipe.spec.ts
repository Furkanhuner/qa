import type { ArgumentMetadata } from '@nestjs/common';
import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ZodValidationPipe } from './zod-validation.pipe';

const schema = z.object({ name: z.string().min(1) });
const bodyMetadata: ArgumentMetadata = { type: 'body' };

describe('ZodValidationPipe', () => {
  it('throws BadRequestException (400) for a payload that fails validation', () => {
    const pipe = new ZodValidationPipe(schema);

    expect(() => pipe.transform({ name: '' }, bodyMetadata)).toThrow(BadRequestException);

    try {
      pipe.transform({ name: '' }, bodyMetadata);
      throw new Error('expected transform to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      expect((err as BadRequestException).getStatus()).toBe(400);
    }
  });

  it('returns the parsed value for a payload that passes validation', () => {
    const pipe = new ZodValidationPipe(schema);

    const result = pipe.transform({ name: 'ok' }, bodyMetadata);

    expect(result).toEqual({ name: 'ok' });
  });

  it('passes non-body metadata through unchanged, even for invalid shapes', () => {
    const pipe = new ZodValidationPipe(schema);
    const queryMetadata: ArgumentMetadata = { type: 'query' };

    const result = pipe.transform({ anything: true }, queryMetadata);

    expect(result).toEqual({ anything: true });
  });
});
