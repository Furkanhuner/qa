import { z } from "zod";

/**
 * @qratix/shared
 *
 * Single source of truth for zod schemas and derived types shared between
 * apps/web and apps/api. This package is consumed as PURE TypeScript SOURCE
 * (never built) — see Section 2.1 of ai-test-platform-plan.md.
 */

export const SHARED_VERSION = "0.0.1";

export const LocaleSchema = z.enum(["tr", "en"]);
export type Locale = z.infer<typeof LocaleSchema>;
