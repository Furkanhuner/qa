"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { Project } from "@qratix/shared";
import { api } from "@/lib/api";
import { useApiResource } from "@/lib/useApiResource";
import { EmptyState, ErrorState, LoadingState } from "@/components/StateViews";

export default function ProjectsPage() {
  const t = useTranslations("projects");
  const locale = useLocale();

  const { data: projects, loading, error, reload } = useApiResource<Project[]>(
    () => api.get<Project[]>("/projects"),
    [],
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          {t("pageTitle")}
        </h1>
        <Link
          href="/projects/new"
          className="inline-flex items-center rounded-md bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          {t("newProject")}
        </Link>
      </div>

      {loading && <LoadingState label={t("loading")} />}

      {!loading && error && (
        <ErrorState
          title={t("error.title")}
          message={error.message}
          retryLabel={t("error.retry")}
          onRetry={reload}
        />
      )}

      {!loading && !error && projects && projects.length === 0 && (
        <EmptyState
          title={t("empty.title")}
          description={t("empty.description")}
          action={
            <Link
              href="/projects/new"
              className="rounded-md bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {t("empty.cta")}
            </Link>
          }
        />
      )}

      {!loading && !error && projects && projects.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">{t("table.name")}</th>
                <th className="px-4 py-2.5 font-medium">{t("table.baseUrl")}</th>
                <th className="px-4 py-2.5 font-medium">{t("table.createdAt")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {projects.map((project) => (
                <tr key={project.id} className="bg-white hover:bg-zinc-50 dark:bg-zinc-950 dark:hover:bg-zinc-900">
                  <td className="px-4 py-3">
                    <Link
                      href={`/projects/${project.id}`}
                      className="font-medium text-zinc-900 hover:underline dark:text-zinc-50"
                    >
                      {project.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">{project.base_url}</td>
                  <td className="px-4 py-3 text-zinc-500 dark:text-zinc-500">
                    {new Intl.DateTimeFormat(locale).format(new Date(project.created_at))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
