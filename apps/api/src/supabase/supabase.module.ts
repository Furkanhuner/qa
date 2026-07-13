import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Env } from '../config/env.schema';

/**
 * DI token for the singleton Supabase client. The service_role key never
 * leaves apps/api (Section 9, invariant 5) — this is the only place a
 * Supabase client is constructed.
 */
export const SUPABASE_CLIENT = Symbol('SUPABASE_CLIENT');

@Global()
@Module({
  providers: [
    {
      provide: SUPABASE_CLIENT,
      inject: [ConfigService],
      useFactory: (configService: ConfigService<Env, true>): SupabaseClient => {
        const url = configService.get('SUPABASE_URL', { infer: true });
        const serviceRoleKey = configService.get('SUPABASE_SERVICE_ROLE_KEY', { infer: true });
        return createClient(url, serviceRoleKey, {
          auth: { persistSession: false },
        });
      },
    },
  ],
  exports: [SUPABASE_CLIENT],
})
export class SupabaseModule {}
