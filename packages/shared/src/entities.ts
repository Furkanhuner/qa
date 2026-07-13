import { z } from "zod";
import { PlanSchema } from "./plan";

/**
 * DB row schemas (Section 4 of ai-test-platform-plan.md). These mirror the
 * Supabase tables column-for-column. They are intentionally NOT `.strict()`:
 * DB rows may grow extra columns (e.g. `updated_at`) over time without that
 * being a contract violation the way an invented field in a Plan is.
 *
 * `element_inventories` is owned by inventory.ts (ElementInventorySchema) —
 * not redefined here to keep one concern per file.
 */

// ---------------------------------------------------------------------------
// Shared enums (executor + UI both import these directly)
// ---------------------------------------------------------------------------

export const TestDefinitionTypeSchema = z.enum(["ui", "api", "manual"]);
export type TestDefinitionType = z.infer<typeof TestDefinitionTypeSchema>;

export const SuiteRunStatusSchema = z.enum([
  "running",
  "passed",
  "failed",
  "partial",
]);
export type SuiteRunStatus = z.infer<typeof SuiteRunStatusSchema>;

export const TestRunStatusSchema = z.enum([
  "queued",
  "running",
  "passed",
  "passed_retried",
  "failed",
  "skipped_dependency",
  "skipped_manual",
]);
export type TestRunStatus = z.infer<typeof TestRunStatusSchema>;

export const StepStatusSchema = z.enum(["passed", "failed", "skipped"]);
export type StepStatus = z.infer<typeof StepStatusSchema>;

export const SuggestionSourceSchema = z.enum(["page", "api"]);
export type SuggestionSource = z.infer<typeof SuggestionSourceSchema>;

export const SuggestionStatusSchema = z.enum(["new", "converted", "dismissed"]);
export type SuggestionStatus = z.infer<typeof SuggestionStatusSchema>;

export const SuiteRunModeSchema = z.enum(["sequential", "parallel"]);
export type SuiteRunMode = z.infer<typeof SuiteRunModeSchema>;

// ---------------------------------------------------------------------------
// Slug (test_definitions.key)
// ---------------------------------------------------------------------------

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const SlugSchema = z.string().regex(SLUG_PATTERN, "must be a lowercase, hyphen-separated slug");

// ---------------------------------------------------------------------------
// Common column shapes
// ---------------------------------------------------------------------------

const IdSchema = z.string().uuid();
const TimestampSchema = z.string();

// ---------------------------------------------------------------------------
// projects
// ---------------------------------------------------------------------------

export const ProjectSchema = z.object({
  id: IdSchema,
  name: z.string(),
  base_url: z.string().url(),
  openapi_source: z.string().nullable(),
  created_at: TimestampSchema,
});
export type Project = z.infer<typeof ProjectSchema>;

// ---------------------------------------------------------------------------
// environments
// ---------------------------------------------------------------------------

export const EnvironmentVariableSchema = z
  .object({
    value: z.string(),
    secret: z.boolean(),
  })
  .strict();
export type EnvironmentVariable = z.infer<typeof EnvironmentVariableSchema>;

export const EnvironmentVariablesSchema = z.record(z.string(), EnvironmentVariableSchema);
export type EnvironmentVariables = z.infer<typeof EnvironmentVariablesSchema>;

export const EnvironmentSchema = z.object({
  id: IdSchema,
  project_id: IdSchema,
  name: z.string(),
  base_url_override: z.string().url().nullable(),
  variables: EnvironmentVariablesSchema,
  created_at: TimestampSchema,
});
export type Environment = z.infer<typeof EnvironmentSchema>;

// ---------------------------------------------------------------------------
// test_definitions
// ---------------------------------------------------------------------------

export const ManualStepSchema = z
  .object({
    description: z.string(),
  })
  .strict();
export type ManualStep = z.infer<typeof ManualStepSchema>;

export const TestDefinitionSchema = z.object({
  id: IdSchema,
  project_id: IdSchema,
  key: SlugSchema,
  title: z.string(),
  type: TestDefinitionTypeSchema,
  instruction: z.string(),
  // null for manual tests
  plan: PlanSchema.nullable(),
  retries: z.number().int().min(0).max(2).default(0),
  manual_steps: z.array(ManualStepSchema).nullable(),
  created_at: TimestampSchema,
});
export type TestDefinition = z.infer<typeof TestDefinitionSchema>;

// ---------------------------------------------------------------------------
// test_dependencies (PK: both columns; self-reference forbidden)
// ---------------------------------------------------------------------------

export const TestDependencySchema = z
  .object({
    test_id: IdSchema,
    depends_on_test_id: IdSchema,
  })
  .refine((dep) => dep.test_id !== dep.depends_on_test_id, {
    message: "a test cannot depend on itself",
    path: ["depends_on_test_id"],
  });
export type TestDependency = z.infer<typeof TestDependencySchema>;

// ---------------------------------------------------------------------------
// tags / test_tags
// ---------------------------------------------------------------------------

export const TagSchema = z.object({
  id: IdSchema,
  project_id: IdSchema,
  name: z.string(),
  color: z.string(),
  created_at: TimestampSchema,
});
export type Tag = z.infer<typeof TagSchema>;

export const TestTagSchema = z.object({
  test_id: IdSchema,
  tag_id: IdSchema,
});
export type TestTag = z.infer<typeof TestTagSchema>;

// ---------------------------------------------------------------------------
// suites
// ---------------------------------------------------------------------------

export const TagFilterSchema = z.object({
  tagIds: z.array(IdSchema).default([]),
});
export type TagFilter = z.infer<typeof TagFilterSchema>;

export const NotifyConfigSchema = z
  .object({
    webhookUrl: z.string().url().optional(),
    email: z.string().email().optional(),
    onFailureOnly: z.boolean().default(false),
  })
  .strict();
export type NotifyConfig = z.infer<typeof NotifyConfigSchema>;

export const SuiteSchema = z.object({
  id: IdSchema,
  project_id: IdSchema,
  name: z.string(),
  tag_filter: TagFilterSchema,
  extra_test_ids: z.array(IdSchema).default([]),
  run_mode: SuiteRunModeSchema.default("sequential"),
  notify_config: NotifyConfigSchema.nullable(),
  created_at: TimestampSchema,
});
export type Suite = z.infer<typeof SuiteSchema>;

// ---------------------------------------------------------------------------
// suite_runs
// ---------------------------------------------------------------------------

export const SuiteRunSchema = z.object({
  id: IdSchema,
  suite_id: IdSchema,
  environment_id: IdSchema,
  status: SuiteRunStatusSchema,
  passed: z.number().int().min(0),
  failed: z.number().int().min(0),
  skipped: z.number().int().min(0),
  ai_summary: z.string().nullable(),
  started_at: TimestampSchema,
  finished_at: TimestampSchema.nullable(),
});
export type SuiteRun = z.infer<typeof SuiteRunSchema>;

// ---------------------------------------------------------------------------
// test_runs
// ---------------------------------------------------------------------------

export const TestRunSchema = z.object({
  id: IdSchema,
  definition_id: IdSchema,
  suite_run_id: IdSchema.nullable(),
  environment_id: IdSchema,
  status: TestRunStatusSchema,
  duration_ms: z.number().int().min(0).nullable(),
  // TEMPLATE — secrets are never resolved before being persisted here.
  plan_snapshot: PlanSchema.nullable(),
  ai_summary: z.string().nullable(),
  provider: z.string(),
  started_at: TimestampSchema.nullable(),
  finished_at: TimestampSchema.nullable(),
});
export type TestRun = z.infer<typeof TestRunSchema>;

// ---------------------------------------------------------------------------
// run_steps
// ---------------------------------------------------------------------------

export const RunStepSchema = z.object({
  id: IdSchema,
  run_id: IdSchema,
  index: z.number().int().min(0),
  action: z.string(),
  selector_or_url: z.string(),
  status: StepStatusSchema,
  error: z.string().nullable(),
  duration_ms: z.number().int().min(0),
  screenshot_path: z.string().nullable(),
});
export type RunStep = z.infer<typeof RunStepSchema>;

// ---------------------------------------------------------------------------
// manual_run_steps
// ---------------------------------------------------------------------------

export const ManualRunStepSchema = z.object({
  id: IdSchema,
  run_id: IdSchema,
  index: z.number().int().min(0),
  status: StepStatusSchema,
  note: z.string().nullable(),
  attachment_path: z.string().nullable(),
});
export type ManualRunStep = z.infer<typeof ManualRunStepSchema>;

// ---------------------------------------------------------------------------
// suggestions
// ---------------------------------------------------------------------------

export const SuggestionSchema = z.object({
  id: IdSchema,
  project_id: IdSchema,
  source: SuggestionSourceSchema,
  category: z.string(),
  instruction_text: z.string(),
  status: SuggestionStatusSchema,
  created_at: TimestampSchema,
});
export type Suggestion = z.infer<typeof SuggestionSchema>;

// ---------------------------------------------------------------------------
// api_keys (Phase 3)
// ---------------------------------------------------------------------------

export const ApiKeySchema = z.object({
  id: IdSchema,
  name: z.string(),
  hashed_key: z.string(),
  created_at: TimestampSchema,
});
export type ApiKey = z.infer<typeof ApiKeySchema>;
