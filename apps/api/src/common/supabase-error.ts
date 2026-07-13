import { ConflictException, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import type { PostgrestError } from '@supabase/supabase-js';

const logger = new Logger('SupabaseError');

/**
 * Translates a Supabase/PostgREST error into a Nest HttpException.
 *
 * The thrown exception body is always a safe, generic message — the raw
 * `error.message` / `error.details` (which can leak connection strings or
 * schema details) is only ever logged server-side, never returned to the
 * client.
 */
export function mapSupabaseError(error: PostgrestError, notFoundMessage?: string): never {
  logger.warn(`Supabase error (code=${error.code}): ${error.message}`);

  if (error.code === 'PGRST116') {
    throw new NotFoundException(notFoundMessage ?? 'Resource not found');
  }

  if (error.code === '23505') {
    throw new ConflictException('Resource already exists');
  }

  throw new InternalServerErrorException('Database error');
}
