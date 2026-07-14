import {
  Inject,
  Injectable,
  Logger,
  RequestTimeoutException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AnalyzeRequestDto, ElementInventory, InventoryElement } from '@qratix/shared';
import { SUPABASE_CLIENT } from '../supabase/supabase.module';
import { mapSupabaseError } from '../common/supabase-error';
import { ProjectsService } from '../projects/projects.service';
import { OVERALL_REQUEST_BUDGET_MS } from './constants';
import { extractInventory, NavigationError } from './extract';

/** Inventory list row without the (potentially large) elements payload. */
export interface InventorySummary {
  id: string;
  project_id: string;
  url: string;
  element_count: number;
  captured_at: string;
}

@Injectable()
export class AnalyzerService {
  private readonly logger = new Logger(AnalyzerService.name);

  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
    private readonly projects: ProjectsService,
  ) {}

  async analyze(projectId: string, dto: AnalyzeRequestDto): Promise<ElementInventory> {
    const project = await this.projects.findOne(projectId);
    const url = dto.url ?? project.base_url;

    const elements = await this.extractWithBudget(url);
    this.logger.log(`extracted ${elements.length} elements from ${url}`);

    const { data, error } = await this.supabase
      .from('element_inventories')
      .insert({ project_id: projectId, url, elements, captured_at: new Date().toISOString() })
      .select()
      .single();

    if (error) {
      mapSupabaseError(error, undefined);
    }

    return data as ElementInventory;
  }

  private async extractWithBudget(url: string): Promise<InventoryElement[]> {
    let budgetTimer: NodeJS.Timeout | undefined;
    const budget = new Promise<never>((_, reject) => {
      budgetTimer = setTimeout(
        () => reject(new RequestTimeoutException(`Analysis of ${url} exceeded the time budget`)),
        OVERALL_REQUEST_BUDGET_MS,
      );
    });

    try {
      return await Promise.race([extractInventory(url), budget]);
    } catch (err) {
      if (err instanceof NavigationError) {
        throw new UnprocessableEntityException(err.message);
      }
      throw err;
    } finally {
      clearTimeout(budgetTimer);
    }
  }

  async listForProject(projectId: string): Promise<InventorySummary[]> {
    await this.projects.findOne(projectId); // 404 for unknown projects

    const { data, error } = await this.supabase
      .from('element_inventories')
      .select('id, project_id, url, elements, captured_at')
      .eq('project_id', projectId)
      .order('captured_at', { ascending: false });

    if (error) {
      mapSupabaseError(error, undefined);
    }

    return (data as ElementInventory[]).map(({ elements, ...row }) => ({
      ...row,
      element_count: elements.length,
    }));
  }

  async findOne(id: string): Promise<ElementInventory> {
    const { data, error } = await this.supabase.from('element_inventories').select('*').eq('id', id).single();

    if (error) {
      mapSupabaseError(error, 'Inventory not found');
    }

    return data as ElementInventory;
  }
}
