import { ConflictException, Inject, Injectable } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CreateEnvironmentDto, Environment, EnvironmentVariables, UpdateEnvironmentDto } from '@qratix/shared';
import { SUPABASE_CLIENT } from '../supabase/supabase.module';
import { mapSupabaseError } from '../common/supabase-error';
import { maskVariables } from './mask-variables';

const MASKED_SENTINEL = '***';

/**
 * Reconciles an incoming (client-supplied) `variables` map against the
 * currently stored one for a PATCH: any entry that is still the masked
 * sentinel ('***' + secret: true) is replaced with the real stored value
 * for that key, so a GET -> edit -> PATCH round trip never overwrites a
 * secret the client never saw unmasked. If the key doesn't exist in the
 * stored row (a bogus '***' sent for a brand-new key), the incoming value
 * is kept as-is.
 */
function reconcileVariables(stored: EnvironmentVariables, incoming: EnvironmentVariables): EnvironmentVariables {
  const reconciled: EnvironmentVariables = {};

  for (const [key, variable] of Object.entries(incoming)) {
    if (variable.secret && variable.value === MASKED_SENTINEL && stored[key]) {
      reconciled[key] = stored[key];
    } else {
      reconciled[key] = variable;
    }
  }

  return reconciled;
}

@Injectable()
export class EnvironmentsService {
  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  async create(projectId: string, dto: CreateEnvironmentDto): Promise<Environment> {
    const { data, error } = await this.supabase
      .from('environments')
      .insert({
        project_id: projectId,
        name: dto.name,
        base_url_override: dto.base_url_override ?? null,
        variables: dto.variables,
      })
      .select()
      .single();

    if (error) {
      mapSupabaseError(error, undefined);
    }

    return { ...(data as Environment), variables: maskVariables((data as Environment).variables) };
  }

  async findAllForProject(projectId: string): Promise<Environment[]> {
    const { data, error } = await this.supabase
      .from('environments')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false });

    if (error) {
      mapSupabaseError(error, undefined);
    }

    return (data as Environment[]).map((environment) => ({
      ...environment,
      variables: maskVariables(environment.variables),
    }));
  }

  async findOne(id: string): Promise<Environment> {
    const environment = await this.findOneRaw(id);
    return { ...environment, variables: maskVariables(environment.variables) };
  }

  async update(id: string, dto: UpdateEnvironmentDto): Promise<Environment> {
    let variables = dto.variables;

    if (variables) {
      const current = await this.findOneRaw(id);
      variables = reconcileVariables(current.variables, variables);
    }

    const { data, error } = await this.supabase
      .from('environments')
      .update({ ...dto, ...(variables ? { variables } : {}) })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      mapSupabaseError(error, 'Environment not found');
    }

    return { ...(data as Environment), variables: maskVariables((data as Environment).variables) };
  }

  /**
   * A project must always keep at least one environment, so deleting the
   * last remaining environment for a project is rejected with 409 rather
   * than allowed to leave the project environment-less.
   */
  async remove(id: string): Promise<void> {
    const environment = await this.findOneRaw(id);

    const { count, error: countError } = await this.supabase
      .from('environments')
      .select('id', { count: 'exact', head: true })
      .eq('project_id', environment.project_id);

    if (countError) {
      mapSupabaseError(countError, undefined);
    }

    if ((count ?? 0) <= 1) {
      throw new ConflictException('a project must always keep at least one environment');
    }

    const { error } = await this.supabase.from('environments').delete().eq('id', id);
    if (error) {
      mapSupabaseError(error, undefined);
    }
  }

  /** Fetches the unmasked, as-stored row. Never returned directly to a controller. */
  private async findOneRaw(id: string): Promise<Environment> {
    const { data, error } = await this.supabase.from('environments').select('*').eq('id', id).single();

    if (error) {
      mapSupabaseError(error, 'Environment not found');
    }

    return data as Environment;
  }
}
