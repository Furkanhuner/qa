"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { Tag } from "@qratix/shared";
import { api, ApiError } from "@/lib/api";
import { useApiResource } from "@/lib/useApiResource";
import { EmptyState, ErrorState, LoadingState } from "./StateViews";
import { TagForm } from "./TagForm";

type Mode = { kind: "list" } | { kind: "create" } | { kind: "edit"; tag: Tag };

export function TagsSection({ projectId }: { projectId: string }) {
  const t = useTranslations("tags");
  const tCommon = useTranslations("common");

  const {
    data: tags,
    loading,
    error,
    reload,
  } = useApiResource<Tag[]>(() => api.get<Tag[]>(`/projects/${projectId}/tags`), [projectId]);

  const [mode, setMode] = useState<Mode>({ kind: "list" });
  const [deleteTarget, setDeleteTarget] = useState<Tag | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  function handleSaved() {
    setMode({ kind: "list" });
    reload();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.delete(`/tags/${deleteTarget.id}`);
      setDeleteTarget(null);
      reload();
    } catch (error) {
      setDeleteError(error instanceof ApiError ? error.message : t("errors.generic"));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">{t("title")}</h2>
        {mode.kind === "list" && (
          <button
            type="button"
            onClick={() => setMode({ kind: "create" })}
            className="inline-flex items-center rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            {t("newTag")}
          </button>
        )}
      </div>

      {mode.kind === "create" && (
        <TagForm projectId={projectId} onCancel={() => setMode({ kind: "list" })} onSaved={handleSaved} />
      )}

      {mode.kind === "edit" && (
        <TagForm
          projectId={projectId}
          tag={mode.tag}
          onCancel={() => setMode({ kind: "list" })}
          onSaved={handleSaved}
        />
      )}

      {mode.kind === "list" && (
        <>
          {loading && <LoadingState label={t("loading")} />}

          {!loading && error && (
            <ErrorState
              title={t("error.title")}
              message={error.message}
              retryLabel={t("error.retry")}
              onRetry={reload}
            />
          )}

          {!loading && !error && tags && tags.length === 0 && (
            <EmptyState title={t("empty.title")} description={t("empty.description")} />
          )}

          {!loading && !error && tags && tags.length > 0 && (
            <ul className="flex flex-col gap-2">
              {tags.map((tag) => (
                <li
                  key={tag.id}
                  className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <span className="flex items-center gap-2 text-sm text-zinc-800 dark:text-zinc-200">
                    <span
                      aria-hidden
                      className="h-3.5 w-3.5 rounded-full border border-black/10 dark:border-white/10"
                      style={{ backgroundColor: tag.color }}
                    />
                    {tag.name}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setMode({ kind: "edit", tag })}
                      className="text-xs font-medium text-zinc-700 hover:underline dark:text-zinc-300"
                    >
                      {tCommon("actions.edit")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget(tag);
                      }}
                      className="text-xs font-medium text-red-600 hover:underline dark:text-red-400"
                    >
                      {tCommon("actions.delete")}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {deleteTarget && (
        <div className="flex flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div>
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-50">{t("deleteConfirm.title")}</p>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{t("deleteConfirm.message")}</p>
          </div>

          {deleteError && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
              {deleteError}
            </p>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={confirmDelete}
              disabled={deleting}
              className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
            >
              {tCommon("actions.delete")}
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleteTarget(null);
                setDeleteError(null);
              }}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
            >
              {tCommon("actions.cancel")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
