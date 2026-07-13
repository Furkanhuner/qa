"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Environment } from "@qratix/shared";
import { api, ApiError } from "@/lib/api";
import { useApiResource } from "@/lib/useApiResource";
import { EmptyState, ErrorState, LoadingState } from "./StateViews";
import { EnvironmentForm } from "./EnvironmentForm";

type Mode = { kind: "list" } | { kind: "create" } | { kind: "edit"; environment: Environment };

export function EnvironmentsSection({ projectId }: { projectId: string }) {
  const t = useTranslations("environments");
  const tCommon = useTranslations("common");
  const locale = useLocale();

  const {
    data: environments,
    loading,
    error,
    reload,
  } = useApiResource<Environment[]>(() => api.get<Environment[]>(`/projects/${projectId}/environments`), [
    projectId,
  ]);

  const [mode, setMode] = useState<Mode>({ kind: "list" });
  const [deleteTarget, setDeleteTarget] = useState<Environment | null>(null);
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
      await api.delete(`/environments/${deleteTarget.id}`);
      setDeleteTarget(null);
      reload();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setDeleteError(t("errors.lastEnvironment"));
      } else {
        setDeleteError(t("errors.generic"));
      }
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
            {t("newEnvironment")}
          </button>
        )}
      </div>

      {mode.kind === "create" && (
        <EnvironmentForm projectId={projectId} onCancel={() => setMode({ kind: "list" })} onSaved={handleSaved} />
      )}

      {mode.kind === "edit" && (
        <EnvironmentForm
          projectId={projectId}
          environment={mode.environment}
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

          {!loading && !error && environments && environments.length === 0 && (
            <EmptyState title={t("empty.title")} description={t("empty.description")} />
          )}

          {!loading && !error && environments && environments.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-left text-sm">
                <thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">{t("table.name")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("table.baseUrl")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("table.variables")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("table.createdAt")}</th>
                    <th className="px-4 py-2.5 font-medium">{t("table.actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {environments.map((environment) => (
                    <tr key={environment.id} className="bg-white dark:bg-zinc-950">
                      <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-50">{environment.name}</td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                        {environment.base_url_override ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                        {t("variablesCount", { count: Object.keys(environment.variables).length })}
                      </td>
                      <td className="px-4 py-3 text-zinc-500 dark:text-zinc-500">
                        {new Intl.DateTimeFormat(locale).format(new Date(environment.created_at))}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setMode({ kind: "edit", environment })}
                            className="text-xs font-medium text-zinc-700 hover:underline dark:text-zinc-300"
                          >
                            {t("actions.edit")}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(environment);
                            }}
                            className="text-xs font-medium text-red-600 hover:underline dark:text-red-400"
                          >
                            {t("actions.delete")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
              {t("deleteConfirm.confirm")}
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
