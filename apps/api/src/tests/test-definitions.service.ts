import { Inject, Injectable } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CreateTestDefinitionDto, Tag, TestDefinition, UpdateTestDefinitionDto } from '@qratix/shared';
import { SUPABASE_CLIENT } from '../supabase/supabase.module';
import { mapSupabaseError } from '../common/supabase-error';

/** Test list/detail rows carry their tags for the UI's tag filter chips. */
export type TestWithTags = TestDefinition & { tags: Tag[] };

/** Supabase nested-select row shape before flattening. */
type TestRow = TestDefinition & { test_tags: { tags: Tag | null }[] | null };

const TEST_SELECT = '*, test_tags(tags(*))';

function flatten(row: TestRow): TestWithTags {
  const { test_tags, ...test } = row;
  const tags = (test_tags ?? []).map((assignment) => assignment.tags).filter((tag): tag is Tag => tag !== null);
  return { ...(test as TestDefinition), tags };
}

@Injectable()
export class TestDefinitionsService {
  constructor(@Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient) {}

  async create(projectId: string, dto: CreateTestDefinitionDto): Promise<TestWithTags> {
    const { data, error } = await this.supabase
      .from('test_definitions')
      .insert({
        project_id: projectId,
        key: dto.key,
        title: dto.title,
        type: dto.type,
        instruction: dto.instruction,
        plan: dto.plan ?? null,
        retries: dto.retries ?? 0,
        manual_steps: dto.manual_steps ?? null,
      })
      .select(TEST_SELECT)
      .single();

    if (error) {
      // 23505 (unique_violation) surfaces as 409: key slug already used in this project.
      mapSupabaseError(error, undefined);
    }
    return flatten(data as TestRow);
  }

  /** Optional tagId narrows the list to tests carrying that tag. */
  async findAllForProject(projectId: string, tagId?: string): Promise<TestWithTags[]> {
    let testIds: string[] | undefined;
    if (tagId) {
      const { data: assignments, error: tagError } = await this.supabase
        .from('test_tags')
        .select('test_id')
        .eq('tag_id', tagId);
      if (tagError) {
        mapSupabaseError(tagError, undefined);
      }
      testIds = (assignments as { test_id: string }[]).map((a) => a.test_id);
      if (testIds.length === 0) return [];
    }

    let query = this.supabase
      .from('test_definitions')
      .select(TEST_SELECT)
      .eq('project_id', projectId)
      .order('created_at', { ascending: false });
    if (testIds) {
      query = query.in('id', testIds);
    }

    const { data, error } = await query;
    if (error) {
      mapSupabaseError(error, undefined);
    }
    return (data as TestRow[]).map(flatten);
  }

  async findOne(id: string): Promise<TestWithTags> {
    const { data, error } = await this.supabase.from('test_definitions').select(TEST_SELECT).eq('id', id).single();

    if (error) {
      mapSupabaseError(error, 'Test not found');
    }
    return flatten(data as TestRow);
  }

  async update(id: string, dto: UpdateTestDefinitionDto): Promise<TestWithTags> {
    const { data, error } = await this.supabase
      .from('test_definitions')
      .update(dto)
      .eq('id', id)
      .select(TEST_SELECT)
      .single();

    if (error) {
      mapSupabaseError(error, 'Test not found');
    }
    return flatten(data as TestRow);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id); // 404 before a silent 0-row delete

    const { error } = await this.supabase.from('test_definitions').delete().eq('id', id);
    if (error) {
      mapSupabaseError(error, undefined);
    }
  }

  /** Wholesale replacement keeps the API simple: delete existing, insert new. */
  async setTags(id: string, tagIds: string[]): Promise<TestWithTags> {
    await this.findOne(id);

    const { error: deleteError } = await this.supabase.from('test_tags').delete().eq('test_id', id);
    if (deleteError) {
      mapSupabaseError(deleteError, undefined);
    }

    if (tagIds.length > 0) {
      const { error: insertError } = await this.supabase
        .from('test_tags')
        .insert(tagIds.map((tagId) => ({ test_id: id, tag_id: tagId })));
      if (insertError) {
        mapSupabaseError(insertError, undefined);
      }
    }

    return this.findOne(id);
  }
}
