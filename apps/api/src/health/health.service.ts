import { Inject, Injectable, Logger } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CLIENT } from '../supabase/supabase.module';

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  /**
   * Runs a real query against Supabase. Zero rows is a healthy response
   * (the table simply may be empty pre-migration usage); any query error
   * (including "relation does not exist" before migrations are pushed)
   * is reported as 'error'.
   */
  async checkDb(): Promise<'ok' | 'error'> {
    try {
      const { error } = await this.supabase.from('projects').select('id').limit(1);
      if (error) {
        this.logger.warn(`db health check failed: ${error.message}`);
        return 'error';
      }
      return 'ok';
    } catch (err) {
      this.logger.warn(`db health check threw: ${err instanceof Error ? err.message : String(err)}`);
      return 'error';
    }
  }
}
