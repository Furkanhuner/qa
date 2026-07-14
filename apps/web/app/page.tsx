"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import type { Project, TestRun } from "@qratix/shared";
import { api } from "@/lib/api";
import { useApiResource } from "@/lib/useApiResource";
import { EmptyState, ErrorState, LoadingState } from "@/components/StateViews";
import { RunStatusBadge, formatDuration } from "@/components/RunsSection";

type RecentRun = TestRun & { test_definitions: { title: string; project_id: string } | null };

export default function DashboardPage() {
  const t = useTranslations("dashboard");

  const projects = useApiResource<Project[]>(() => api.get<Project[]>("/projects"), []);
  const runs = useApiResource<RecentRun[]>(() => api.get<RecentRun[]>("/runs/recent?limit=10"), []);

  const runData = runs.data ?? [];
  const passed = runData.filter((r) => r.status === "passed" || r.status === "passed_retried").length;
  const failed = runData.filter((r) => r.status === "failed").length;

  const stats = [
    { key: "projects", value: projects.data ? String(projects.data.length) : "—" },
    { key: "recentPassed", value: runs.data ? String(passed) : "—" },
    { key: "recentFailed", value: runs.data ? String(failed) : "—" },
  ] as const;

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">{t("title")}</h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{t("subtitle")}</p>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <div
            key={stat.key}
            className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              {t(`stats.${stat.key}`)}
            </p>
            <p className="mt-2 text-2xl font-semibold text-zinc-900 dark:text-zinc-50">{stat.value}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">{t("recentRuns.title")}</h2>
          <Link href="/projects" className="text-sm font-medium text-zinc-600 hover:underline dark:text-zinc-400">
            {t("cta.viewProjects")}
          </Link>
        </div>

        {runs.loading && <LoadingState label={t("recentRuns.loading")} />}
        {!runs.loading && runs.error && (
          <ErrorState
            title={t("recentRuns.error")}
            message={runs.error.message}
            retryLabel={t("recentRuns.retry")}
            onRetry={runs.reload}
          />
        )}
        {!runs.loading && !runs.error && runData.length === 0 && (
          <EmptyState title={t("recentRuns.empty")} description={t("recentRuns.emptyHint")} />
        )}
        {!runs.loading && !runs.error && runData.length > 0 && (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {runData.map((run) => (
              <li key={run.id}>
                <Link
                  href={`/runs/${run.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm hover:bg-zinc-50 dark:hover:bg-zinc-950/40"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <RunStatusBadge status={run.status} />
                    <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                      {run.test_definitions?.title ?? t("recentRuns.unknownTest")}
                    </span>
                  </span>
                  <span className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="font-mono">{formatDuration(run.duration_ms)}</span>
                    {run.started_at && <span>{new Date(run.started_at).toLocaleString()}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
