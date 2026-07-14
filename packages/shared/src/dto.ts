import { z } from "zod";
import { LocaleSchema } from "./locale";
import { PlanSchema } from "./plan";
import { EnvironmentVariablesSchema, SlugSchema, TestDefinitionTypeSchema } from "./entities";

/**
 * API request/response DTOs. These are the shapes NestJS controllers accept
 * and return; entities.ts holds the persisted DB row shapes.
 */

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

export const CreateProjectSchema = z.object({
  name: z.string().min(1),
  base_url: z.string().url(),
  openapi_source: z.string().optional(),
});
export type CreateProjectDto = z.infer<typeof CreateProjectSchema>;

export const UpdateProjectSchema = CreateProjectSchema.partial();
export type UpdateProjectDto = z.infer<typeof UpdateProjectSchema>;

// ---------------------------------------------------------------------------
// Environments
// ---------------------------------------------------------------------------

export const CreateEnvironmentSchema = z.object({
  name: z.string().min(1),
  base_url_override: z.string().url().optional(),
  variables: EnvironmentVariablesSchema,
});
export type CreateEnvironmentDto = z.infer<typeof CreateEnvironmentSchema>;

export const UpdateEnvironmentSchema = CreateEnvironmentSchema.partial();
export type UpdateEnvironmentDto = z.infer<typeof UpdateEnvironmentSchema>;

// ---------------------------------------------------------------------------
// Analyzer
// ---------------------------------------------------------------------------

export const AnalyzeRequestSchema = z.object({
  url: z.string().url().optional(),
});
export type AnalyzeRequestDto = z.infer<typeof AnalyzeRequestSchema>;

// ---------------------------------------------------------------------------
// Planner
// ---------------------------------------------------------------------------

export const GeneratePlanRequestSchema = z.object({
  instruction: z.string().min(1),
  inventory_id: z.string().uuid(),
  locale: LocaleSchema,
});
export type GeneratePlanRequestDto = z.infer<typeof GeneratePlanRequestSchema>;

// ---------------------------------------------------------------------------
// Suggestions
// ---------------------------------------------------------------------------

export const GenerateSuggestionsRequestSchema = z.object({
  inventory_id: z.string().uuid(),
  locale: LocaleSchema,
});
export type GenerateSuggestionsRequestDto = z.infer<typeof GenerateSuggestionsRequestSchema>;

export const UpdateSuggestionStatusSchema = z.object({
  status: z.enum(["converted", "dismissed"]),
});
export type UpdateSuggestionStatusDto = z.infer<typeof UpdateSuggestionStatusSchema>;

// ---------------------------------------------------------------------------
// Instruction improver
// ---------------------------------------------------------------------------

export const ImproveInstructionRequestSchema = z.object({
  instruction: z.string().min(1),
  locale: LocaleSchema,
});
export type ImproveInstructionRequestDto = z.infer<typeof ImproveInstructionRequestSchema>;

// ---------------------------------------------------------------------------
// Test definitions
//
// project_id is supplied by the route (e.g. POST /projects/:id/tests), not
// by the request body, so it is intentionally absent from these DTOs.
// ---------------------------------------------------------------------------

export const CreateTestDefinitionSchema = z.object({
  key: SlugSchema,
  title: z.string().min(1),
  type: TestDefinitionTypeSchema,
  instruction: z.string(),
  plan: PlanSchema.nullable().optional(),
  retries: z.number().int().min(0).max(2).default(0),
  manual_steps: z
    .array(z.object({ description: z.string() }).strict())
    .nullable()
    .optional(),
});
export type CreateTestDefinitionDto = z.infer<typeof CreateTestDefinitionSchema>;

export const UpdateTestDefinitionSchema = CreateTestDefinitionSchema.partial();
export type UpdateTestDefinitionDto = z.infer<typeof UpdateTestDefinitionSchema>;

// ---------------------------------------------------------------------------
// Tags
// ---------------------------------------------------------------------------

export const CreateTagSchema = z.object({
  name: z.string().min(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "must be a hex color, e.g. #FF00AA"),
});
export type CreateTagDto = z.infer<typeof CreateTagSchema>;

export const UpdateTagSchema = CreateTagSchema.partial();
export type UpdateTagDto = z.infer<typeof UpdateTagSchema>;

/** Replaces a test's tag assignments wholesale (PUT /tests/:id/tags). */
export const SetTestTagsSchema = z.object({
  tag_ids: z.array(z.string().uuid()),
});
export type SetTestTagsDto = z.infer<typeof SetTestTagsSchema>;

// ---------------------------------------------------------------------------
// Runs
// ---------------------------------------------------------------------------

export const StartRunRequestSchema = z.object({
  environment_id: z.string().uuid(),
  locale: LocaleSchema,
});
export type StartRunRequestDto = z.infer<typeof StartRunRequestSchema>;

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------

export const HealthResponseSchema = z.object({
  status: z.enum(["ok", "error"]),
  db: z.enum(["ok", "error"]),
});
export type HealthResponseDto = z.infer<typeof HealthResponseSchema>;
