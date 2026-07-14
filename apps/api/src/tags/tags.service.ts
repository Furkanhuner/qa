import { Inject, Injectable } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CreateTagDto, Tag, UpdateTagDto } from '@qratix/shared';
import { SUPABASE_CLIENT } from '../supabase/supabase.module';
import { mapSupabaseError } from '../common/supabase-error';

@Injectable()
export class TagsService {
  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  async create(projectId: string, dto: CreateTagDto): Promise<Tag> {
    const { data, error } = await this.supabase
      .from('tags')
      .insert({ project_id: projectId, name: dto.name, color: dto.color })
      .select()
      .single();

    if (error) {
      mapSupabaseError(error, undefined);
    }
    return data as Tag;
  }

  async findAllForProject(projectId: string): Promise<Tag[]> {
    const { data, error } = await this.supabase
      .from('tags')
      .select('*')
      .eq('project_id', projectId)
      .order('name');

    if (error) {
      mapSupabaseError(error, undefined);
    }
    return data as Tag[];
  }

  async update(id: string, dto: UpdateTagDto): Promise<Tag> {
    const { data, error } = await this.supabase.from('tags').update(dto).eq('id', id).select().single();

    if (error) {
      mapSupabaseError(error, 'Tag not found');
    }
    return data as Tag;
  }

  async remove(id: string): Promise<void> {
    const { data, error } = await this.supabase.from('tags').delete().eq('id', id).select();

    if (error) {
      mapSupabaseError(error, undefined);
    }
    if (!data || data.length === 0) {
      mapSupabaseError({ code: 'PGRST116', message: 'no rows', details: '', hint: '', name: 'PostgrestError' }, 'Tag not found');
    }
  }
}
