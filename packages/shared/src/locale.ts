import { z } from "zod";

/**
 * Supported UI/AI-output locales (Section 2.2 — i18n tr/en).
 */
export const LocaleSchema = z.enum(["tr", "en"]);
export type Locale = z.infer<typeof LocaleSchema>;
