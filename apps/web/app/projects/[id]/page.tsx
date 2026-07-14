"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import type { Project } from "@qratix/shared";
import { api } from "@/lib/api";
import { useApiResource } from "@/lib/useApiResource";
import { ErrorState, LoadingState } from "@/components/StateViews";
import { EnvironmentsSection } from "@/components/EnvironmentsSection";
import { TestsSection } from "@/components/TestsSection";
import { TagsSection } from "@/components/TagsSection";

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("projectDetail");

  const {
    data: project,
    loading,
    error,
    reload,
  } = useApiResource<Project>(() => api.get<Project>(`/projects/${id}`), [id]);

  return (
    <div className="flex flex-col gap-8">
      <Link
        href="/projects"
        className="w-fit text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
      >
        &larr; {t("back")}
      </Link>

      {loading && <LoadingState label={t("loading")} />}

      {!loading && error && error.status === 404 && (
        <p className="rounded-lg border border-zinc-200 bg-white px-4 py-6 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          {t("notFound")}
        </p>
      )}

      {!loading && error && error.status !== 404 && (
        <ErrorState title={t("error.title")} message={error.message} retryLabel={t("error.retry")} onRetry={reload} />
      )}

      {!loading && !error && project && (
        <>
          <div className="rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              {project.name}
            </h1>
            <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  {t("baseUrlLabel")}
                </dt>
                <dd className="mt-0.5 text-sm text-zinc-800 dark:text-zinc-200">{project.base_url}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  {t("openapiSourceLabel")}
                </dt>
                <dd className="mt-0.5 truncate text-sm text-zinc-800 dark:text-zinc-200">
                  {project.openapi_source ?? t("noneValue")}
                </dd>
              </div>
            </dl>
          </div>

          <EnvironmentsSection projectId={project.id} />

          <Suspense fallback={<LoadingState label={t("loading")} />}>
            <TestsSection projectId={project.id} />
          </Suspense>

          <TagsSection projectId={project.id} />

          <ComingSoonCard title={t("sections.suggestions")} note={t("comingSoon")} />
        </>
      )}
    </div>
  );
}

function ComingSoonCard({ title, note }: { title: string; note: string }) {
  return (
    <div className="rounded-lg border border-dashed border-zinc-300 p-5 dark:border-zinc-700">
      <h3 className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{title}</h3>
      <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">{note}</p>
    </div>
  );
}
