"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { ElementInventory, Suggestion } from "@qratix/shared";
import { api, ApiError } from "@/lib/api";
import { useApiResource } from "@/lib/useApiResource";
import { EmptyState, ErrorState, LoadingState } from "@/components/StateViews";

const CATEGORY_CLASSES: Record<string, string> = {
  positive: "bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300",
  negative: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300",
  boundary: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
  validation: "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300",
};

/**
 * Page-based test suggestions (spec Section 3, module 3): generate from the
 * latest element inventory (analyzing first when none exists), then a click
 * marks the suggestion converted and prefills the wizard's instruction.
 */
export function SuggestionsSection({ projectId }: { projectId: string }) {
  const t = useTranslations("suggestions");
  const locale = useLocale();
  const router = useRouter();

  const suggestions = useApiResource<Suggestion[]>(
    () => api.get<Suggestion[]>(`/projects/${projectId}/suggestions?status=new`),
    [projectId],
  );

  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function generate() {
    setGenerating(true);
    setGenerateError(null);
    try {
      // Reuse the newest inventory; analyze the project's base_url when none exists.
      const inventories = await api.get<{ id: string }[]>(`/projects/${projectId}/inventories`);
      let inventoryId = inventories[0]?.id;
      if (!inventoryId) {
        const fresh = await api.post<ElementInventory>(`/projects/${projectId}/analyze`, {});
        inventoryId = fresh.id;
      }
      await api.post<Suggestion[]>(`/projects/${projectId}/suggestions/generate`, {
        inventory_id: inventoryId,
        locale,
      });
      suggestions.reload();
    } catch (error) {
      setGenerateError(error instanceof ApiError ? error.message : t("errors.generic"));
    } finally {
      setGenerating(false);
    }
  }

  /** Click → converted + instruction lands in the wizard (spec: field is filled). */
  async function convert(suggestion: Suggestion) {
    setBusyId(suggestion.id);
    try {
      await api.patch(`/suggestions/${suggestion.id}`, { status: "converted" });
    } catch {
      // Conversion bookkeeping failing shouldn't block the user's flow.
    }
    router.push(`/projects/${projectId}/tests/new?instruction=${encodeURIComponent(suggestion.instruction_text)}`);
  }

  async function dismiss(suggestion: Suggestion) {
    setBusyId(suggestion.id);
    try {
      await api.patch(`/suggestions/${suggestion.id}`, { status: "dismissed" });
      suggestions.reload();
    } catch (error) {
      setGenerateError(error instanceof ApiError ? error.message : t("errors.generic"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">{t("title")}</h2>
        <button
          type="button"
          onClick={() => void generate()}
          disabled={generating}
          className="rounded-md bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          {generating ? t("generating") : t("generateButton")}
        </button>
      </div>

      {generating && <p className="text-xs text-zinc-500 dark:text-zinc-400">{t("generatingHint")}</p>}

      {generateError && (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
          {generateError}
        </p>
      )}

      {suggestions.loading && <LoadingState label={t("loading")} />}
      {!suggestions.loading && suggestions.error && (
        <ErrorState
          title={t("loadError")}
          message={suggestions.error.message}
          retryLabel={t("errors.retry")}
          onRetry={suggestions.reload}
        />
      )}
      {!suggestions.loading && !suggestions.error && suggestions.data && suggestions.data.length === 0 && (
        <EmptyState title={t("empty")} description={t("emptyHint")} />
      )}

      {!suggestions.loading && !suggestions.error && suggestions.data && suggestions.data.length > 0 && (
        <ul className="flex flex-col gap-2">
          {suggestions.data.map((suggestion) => (
            <li
              key={suggestion.id}
              className="flex items-start justify-between gap-3 rounded-md border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/40"
            >
              <button
                type="button"
                onClick={() => void convert(suggestion)}
                disabled={busyId === suggestion.id}
                title={t("convertHint")}
                className="flex min-w-0 flex-col items-start gap-1 text-left disabled:opacity-60"
              >
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${CATEGORY_CLASSES[suggestion.category] ?? CATEGORY_CLASSES.positive}`}
                >
                  {t(`categories.${suggestion.category}`)}
                </span>
                <span className="text-sm text-zinc-800 hover:underline dark:text-zinc-200">
                  {suggestion.instruction_text}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void dismiss(suggestion)}
                disabled={busyId === suggestion.id}
                className="shrink-0 rounded-md px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 disabled:opacity-60 dark:hover:bg-zinc-900 dark:hover:text-zinc-200"
              >
                {t("dismiss")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
