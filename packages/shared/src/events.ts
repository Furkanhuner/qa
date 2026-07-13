import { z } from "zod";
import { TestRunStatusSchema } from "./entities";

/**
 * SSE run-stream event contract (`GET /runs/:id/stream`). The Executor
 * (Slice 7) emits these; the UI consumes them to render live run progress.
 */

export const RunStartedEventSchema = z
  .object({
    type: z.literal("run_started"),
    run_id: z.string().uuid(),
  })
  .strict();

export const StepStartedEventSchema = z
  .object({
    type: z.literal("step_started"),
    index: z.number().int().min(0),
    action: z.string(),
    selector_or_url: z.string(),
  })
  .strict();

export const StepFinishedEventSchema = z
  .object({
    type: z.literal("step_finished"),
    index: z.number().int().min(0),
    status: z.enum(["passed", "failed"]),
    duration_ms: z.number().int().min(0),
    error: z.string().optional(),
    screenshot_available: z.boolean().optional(),
  })
  .strict();

export const RunFinishedEventSchema = z
  .object({
    type: z.literal("run_finished"),
    status: TestRunStatusSchema,
    duration_ms: z.number().int().min(0),
  })
  .strict();

export const LogEventSchema = z
  .object({
    type: z.literal("log"),
    message: z.string(),
  })
  .strict();

export const RunEventSchema = z.discriminatedUnion("type", [
  RunStartedEventSchema,
  StepStartedEventSchema,
  StepFinishedEventSchema,
  RunFinishedEventSchema,
  LogEventSchema,
]);
export type RunEvent = z.infer<typeof RunEventSchema>;
