"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { Tag, TestDefinition } from "@qratix/shared";
import { api } from "@/lib/api";
import { useApiResource } from "@/lib/useApiResource";
import { EmptyState, ErrorState, LoadingState } from "./StateViews";

/**
 * GET /projects/:id/tests returns each test with its assigned tags — an
 * API-shape augmentation on top of the DB-row TestDefinition type, so it's
 * modeled locally rather than in @qratix/shared (entities.ts mirrors columns
 * 1:1; `tags` is a join, not a column).
 */
export interface TestWithTags extends TestDefinition {
  tags: Tag[];
}

export const TYPE_BADGE_CLASSES: Record<TestDefinition["type"], string> = {
  ui: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
  api: "bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300",
  manual: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
};

export function TestsSection({ projectId }: { projectId: string }) {
  const t = useTranslations("tests");
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTag = searchParams.get("tag");

  const { data: tags } = useApiResource<Tag[]>(() => api.get<Tag[]>(`/projects/${projectId}/tags`), [projectId]);

  const {
    data: tests,
    loading,
    error,
    reload,
  } = useApiResource<TestWithTags[]>(
    () => api.get<TestWithTags[]>(`/projects/${projectId}/tests${activeTag ? `?tag=${activeTag}` : ""}`),
    [projectId, activeTag],
  );

  function setTagFilter(tagId: string | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (tagId) {
      params.set("tag", tagId);
    } else {
      params.delete("tag");
    }
    const query = params.toString();
    router.push(`/projects/${projectId}${query ? `?${query}` : ""}`);
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">{t("title")}</h2>
        <Link
          href={`/projects/${projectId}/tests/new`}
          className="inline-flex items-center rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          {t("newTest")}
        </Link>
      </div>

      {tags && tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTagFilter(null)}
            className={`rounded-full border px-3 py-1 text-xs font-medium ${
              !activeTag
                ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                : "border-zinc-300 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-900"
            }`}
          >
            {t("filter.all")}
          </button>
          {tags.map((tag) => {
            const isActive = activeTag === tag.id;
            return (
              <button
                key={tag.id}
                type="button"
                onClick={() => setTagFilter(isActive ? null : tag.id)}
                className="rounded-full border px-3 py-1 text-xs font-medium transition-colors"
                style={
                  isActive
                    ? { backgroundColor: tag.color, borderColor: tag.color, color: "#fff" }
                    : { borderColor: tag.color, color: tag.color, backgroundColor: `${tag.color}1a` }
                }
              >
                {tag.name}
              </button>
            );
          })}
        </div>
      )}

      {loading && <LoadingState label={t("loading")} />}

      {!loading && error && (
        <ErrorState title={t("error.title")} message={error.message} retryLabel={t("error.retry")} onRetry={reload} />
      )}

      {!loading && !error && tests && tests.length === 0 && (
        <EmptyState
          title={activeTag ? t("empty.filteredTitle") : t("empty.title")}
          description={t("empty.description")}
          action={
            <Link
              href={`/projects/${projectId}/tests/new`}
              className="inline-flex items-center rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {t("newTest")}
            </Link>
          }
        />
      )}

      {!loading && !error && tests && tests.length > 0 && (
        <ul className="flex flex-col gap-2">
          {tests.map((test) => (
            <li key={test.id}>
              <Link
                href={`/tests/${test.id}`}
                className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-3 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-zinc-900 dark:text-zinc-50">{test.title}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TYPE_BADGE_CLASSES[test.type]}`}>
                      {t(`type.${test.type}`)}
                    </span>
                  </div>
                  <span className="text-xs text-zinc-400 dark:text-zinc-500">
                    {new Intl.DateTimeFormat(locale).format(new Date(test.created_at))}
                  </span>
                </div>
                <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{test.key}</p>
                {test.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {test.tags.map((tag) => (
                      <span
                        key={tag.id}
                        className="rounded-full border px-2 py-0.5 text-xs font-medium"
                        style={{ borderColor: tag.color, color: tag.color, backgroundColor: `${tag.color}1a` }}
                      >
                        {tag.name}
                      </span>
                    ))}
                  </div>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
