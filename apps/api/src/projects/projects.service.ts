import { Inject, Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CreateProjectDto, Project, UpdateProjectDto } from '@qratix/shared';
import { SUPABASE_CLIENT } from '../supabase/supabase.module';
import { mapSupabaseError } from '../common/supabase-error';

@Injectable()
export class ProjectsService {
  private readonly logger = new Logger(ProjectsService.name);

  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  /**
   * Creates a project and its mandatory default environment. If the
   * environment insert fails, the project is deleted (compensating cleanup)
   * so we never leave a project with zero environments behind — a failed
   * cleanup delete is logged but does not mask the original 500.
   */
  async create(dto: CreateProjectDto): Promise<Project> {
    const { data: project, error: projectError } = await this.supabase
      .from('projects')
      .insert({ name: dto.name, base_url: dto.base_url, openapi_source: dto.openapi_source ?? null })
      .select()
      .single();

    if (projectError) {
      mapSupabaseError(projectError, undefined);
    }

    const { error: environmentError } = await this.supabase
      .from('environments')
      .insert({ project_id: project.id, name: 'default', base_url_override: null, variables: {} })
      .select()
      .single();

    if (environmentError) {
      this.logger.warn(
        `default environment insert failed for project ${project.id}, cleaning up: ${environmentError.message}`,
      );
      const { error: cleanupError } = await this.supabase.from('projects').delete().eq('id', project.id);
      if (cleanupError) {
        this.logger.warn(`cleanup delete of project ${project.id} also failed: ${cleanupError.message}`);
      }
      throw new InternalServerErrorException('Failed to create project');
    }

    return project as Project;
  }

  async findAll(): Promise<Project[]> {
    const { data, error } = await this.supabase.from('projects').select('*').order('created_at', { ascending: false });

    if (error) {
      mapSupabaseError(error, undefined);
    }

    return data as Project[];
  }

  async findOne(id: string): Promise<Project> {
    const { data, error } = await this.supabase.from('projects').select('*').eq('id', id).single();

    if (error) {
      mapSupabaseError(error, 'Project not found');
    }

    return data as Project;
  }

  async update(id: string, dto: UpdateProjectDto): Promise<Project> {
    const { data, error } = await this.supabase.from('projects').update(dto).eq('id', id).select().single();

    if (error) {
      mapSupabaseError(error, 'Project not found');
    }

    return data as Project;
  }

  /**
   * Calls findOne() first to trigger a proper 404 when the project doesn't
   * exist, rather than silently succeeding on a 0-row delete (Supabase's
   * delete() doesn't error when no rows match). Environments (and other
   * dependents) are removed by the FK cascade defined in the migration.
   */
  async remove(id: string): Promise<void> {
    await this.findOne(id);

    const { error } = await this.supabase.from('projects').delete().eq('id', id);
    if (error) {
      mapSupabaseError(error, undefined);
    }
  }
}
