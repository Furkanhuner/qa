"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LOCALE_COOKIE, locales, type AppLocale } from "@/i18n/config";

export function LocaleSwitcher() {
  const locale = useLocale();
  const t = useTranslations("common.locale");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function selectLocale(next: AppLocale) {
    if (next === locale) return;
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div
      role="group"
      aria-label={t("label")}
      className="inline-flex rounded-md border border-zinc-300 dark:border-zinc-700 overflow-hidden text-xs font-medium"
    >
      {locales.map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => selectLocale(code)}
          disabled={isPending}
          aria-pressed={locale === code}
          className={`px-2.5 py-1.5 transition-colors disabled:opacity-50 ${
            locale === code
              ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              : "bg-transparent text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          }`}
        >
          {t(code)}
        </button>
      ))}
    </div>
  );
}
