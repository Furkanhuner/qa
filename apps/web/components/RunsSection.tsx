"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { Environment, TestRun } from "@qratix/shared";
import { api, ApiError } from "@/lib/api";
import { useApiResource } from "@/lib/useApiResource";
import { EmptyState, ErrorState, LoadingState } from "@/components/StateViews";

/** Status badge colors shared by the history list and the run detail page. */
export const RUN_STATUS_CLASSES: Record<string, string> = {
  queued: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  running: "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300",
  passed: "bg-green-100 text-green-700 dark:bg-green-950/50 dark:text-green-300",
  passed_retried: "bg-lime-100 text-lime-700 dark:bg-lime-950/50 dark:text-lime-300",
  failed: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300",
  skipped_dependency: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
  skipped_manual: "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400",
};

export function RunStatusBadge({ status }: { status: string }) {
  const t = useTranslations("runs");
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${RUN_STATUS_CLASSES[status] ?? RUN_STATUS_CLASSES.queued}`}
    >
      {t(`status.${status}`)}
    </span>
  );
}

export function formatDuration(ms: number | null): string {
  if (ms === null) return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

/**
 * Run trigger (environment picker → POST /tests/:id/run) + run history for
 * the test detail page. Navigates to the live run view after starting.
 */
export function RunsSection({ testId, projectId }: { testId: string; projectId: string }) {
  const t = useTranslations("runs");
  const locale = useLocale();
  const router = useRouter();

  const environments = useApiResource<Environment[]>(
    () => api.get<Environment[]>(`/projects/${projectId}/environments`),
    [projectId],
  );
  const runs = useApiResource<TestRun[]>(() => api.get<TestRun[]>(`/tests/${testId}/runs`), [testId]);

  const [environmentId, setEnvironmentId] = useState<string>("");
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const effectiveEnvId = environmentId || environments.data?.[0]?.id || "";

  async function startRun() {
    if (!effectiveEnvId) return;
    setStarting(true);
    setStartError(null);
    try {
      const run = await api.post<TestRun>(`/tests/${testId}/run`, {
        environment_id: effectiveEnvId,
        locale,
      });
      router.push(`/runs/${run.id}`);
    } catch (error) {
      setStartError(error instanceof ApiError ? error.message : t("errors.generic"));
      setStarting(false);
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">{t("section.title")}</h2>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{t("section.environment")}</span>
          {environments.loading ? (
            <span className="text-xs text-zinc-400">{t("section.loadingEnvironments")}</span>
          ) : (
            <select
              value={effectiveEnvId}
              onChange={(e) => setEnvironmentId(e.target.value)}
              className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            >
              {(environments.data ?? []).map((env) => (
                <option key={env.id} value={env.id}>
                  {env.name}
                </option>
              ))}
            </select>
          )}
        </label>
        <button
          type="button"
          onClick={() => void startRun()}
          disabled={starting || !effectiveEnvId}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          {starting ? t("section.starting") : t("section.runButton")}
        </button>
      </div>

      {environments.error && (
        <p className="text-sm text-red-600 dark:text-red-400">{t("section.environmentsError")}</p>
      )}
      {startError && (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
          {startError}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          {t("history.title")}
        </h3>

        {runs.loading && <LoadingState label={t("history.loading")} />}
        {!runs.loading && runs.error && (
          <ErrorState
            title={t("history.error")}
            message={runs.error.message}
            retryLabel={t("errors.retry")}
            onRetry={runs.reload}
          />
        )}
        {!runs.loading && !runs.error && runs.data && runs.data.length === 0 && (
          <EmptyState title={t("history.empty")} />
        )}
        {!runs.loading && !runs.error && runs.data && runs.data.length > 0 && (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {runs.data.map((run) => (
              <li key={run.id}>
                <Link
                  href={`/runs/${run.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm hover:bg-zinc-50 dark:hover:bg-zinc-950/40"
                >
                  <span className="flex items-center gap-3">
                    <RunStatusBadge status={run.status} />
                    <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                      {formatDuration(run.duration_ms)}
                    </span>
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {run.started_at ? new Date(run.started_at).toLocaleString() : t("history.notStarted")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
