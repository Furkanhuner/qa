import type { Locale } from "@qratix/shared";
import { LocaleSchema } from "@qratix/shared";

/**
 * i18n foundation (plan Section 2.2): locales tr/en, default en. We reuse
 * the `Locale` type/schema from @qratix/shared rather than redefining it, so
 * the web app and the backend agree on exactly what a "locale" is.
 */

export type AppLocale = Locale;

// Display order for the locale switcher (spec: "EN/TR").
export const locales: AppLocale[] = ["en", "tr"];

export const defaultLocale: AppLocale = "en";

export const LOCALE_COOKIE = "NEXT_LOCALE";

export function isAppLocale(value: string | undefined): value is AppLocale {
  return value !== undefined && LocaleSchema.safeParse(value).success;
}
