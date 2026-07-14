"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { Tag, UiPlan, UiStep } from "@qratix/shared";
import { api, ApiError } from "@/lib/api";
import { useApiResource } from "@/lib/useApiResource";
import { ErrorState, LoadingState } from "@/components/StateViews";
import { TestPlanEditor } from "@/components/TestPlanEditor";
import { RunsSection } from "@/components/RunsSection";
import { TYPE_BADGE_CLASSES, type TestWithTags } from "@/components/TestsSection";

export default function TestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("testDetail");

  const {
    data: test,
    loading,
    error,
    reload,
  } = useApiResource<TestWithTags>(() => api.get<TestWithTags>(`/tests/${id}`), [id]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      {loading && <LoadingState label={t("loading")} />}

      {!loading && error && error.status === 404 && (
        <p className="rounded-lg border border-zinc-200 bg-white px-4 py-6 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          {t("notFound")}
        </p>
      )}

      {!loading && error && error.status !== 404 && (
        <ErrorState title={t("error.title")} message={error.message} retryLabel={t("error.retry")} onRetry={reload} />
      )}

      {!loading && !error && test && <TestDetailBody test={test} onReload={reload} />}
    </div>
  );
}

function TestDetailBody({ test, onReload }: { test: TestWithTags; onReload: () => void }) {
  const t = useTranslations("testDetail");
  const router = useRouter();

  const [editingPlan, setEditingPlan] = useState(false);
  const [showJson, setShowJson] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [planSaveError, setPlanSaveError] = useState<string | null>(null);

  async function handlePlanSave(plan: UiPlan) {
    try {
      await api.patch(`/tests/${test.id}`, { plan });
      setEditingPlan(false);
      setPlanSaveError(null);
      onReload();
    } catch (error) {
      setPlanSaveError(error instanceof ApiError ? error.message : t("errors.generic"));
      throw error;
    }
  }

  async function confirmDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.delete(`/tests/${test.id}`);
      router.push(`/projects/${test.project_id}`);
    } catch (error) {
      setDeleteError(error instanceof ApiError ? error.message : t("errors.generic"));
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={`/projects/${test.project_id}`}
        className="w-fit text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
      >
        &larr; {t("back")}
      </Link>

      <div className="rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">{test.title}</h1>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TYPE_BADGE_CLASSES[test.type]}`}>
                {t(`type.${test.type}`)}
              </span>
            </div>
            <p className="mt-1 font-mono text-xs text-zinc-500 dark:text-zinc-400">{test.key}</p>
          </div>
          <button
            type="button"
            onClick={() => setDeleteConfirmOpen(true)}
            className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30"
          >
            {t("deleteButton")}
          </button>
        </div>

        <div className="mt-4">
          <h3 className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            {t("instructionLabel")}
          </h3>
          <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-800 dark:text-zinc-200">{test.instruction}</p>
        </div>
      </div>

      {deleteConfirmOpen && (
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
              onClick={() => void confirmDelete()}
              disabled={deleting}
              className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
            >
              {t("deleteConfirm.confirm")}
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleteConfirmOpen(false);
                setDeleteError(null);
              }}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
            >
              {t("deleteConfirm.cancel")}
            </button>
          </div>
        </div>
      )}

      <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">{t("planSection.title")}</h2>
          {test.plan && !editingPlan && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowJson((v) => !v)}
                className="text-xs font-medium text-zinc-600 hover:underline dark:text-zinc-400"
              >
                {showJson ? t("planSection.hideJson") : t("planSection.showJson")}
              </button>
              <button
                type="button"
                onClick={() => setEditingPlan(true)}
                className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                {t("planSection.editButton")}
              </button>
            </div>
          )}
        </div>

        {!test.plan && <p className="text-sm text-zinc-500 dark:text-zinc-400">{t("planSection.none")}</p>}

        {test.plan && !editingPlan && (
          <>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t("planSection.target")}: <span className="font-mono">{test.plan.target}</span>
            </p>
            <ReadOnlyStepList steps={test.plan.steps} />
            {showJson && (
              <pre className="max-h-96 overflow-auto rounded-md bg-zinc-950 p-3 text-xs text-zinc-100 dark:bg-black">
                {JSON.stringify(test.plan, null, 2)}
              </pre>
            )}
          </>
        )}

        {test.plan && editingPlan && (
          <>
            {planSaveError && (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
                {planSaveError}
              </p>
            )}
            <TestPlanEditor
              projectId={test.project_id}
              initialPlan={test.plan}
              onCancel={() => setEditingPlan(false)}
              onSave={handlePlanSave}
            />
          </>
        )}
      </section>

      {test.type === "ui" && test.plan && <RunsSection testId={test.id} projectId={test.project_id} />}

      <TagAssignmentSection test={test} onSaved={onReload} />
    </div>
  );
}

function ReadOnlyStepList({ steps }: { steps: UiStep[] }) {
  const t = useTranslations("planEditor");

  return (
    <ol className="flex flex-col gap-2">
      {steps.map((step, index) => (
        <li
          key={index}
          className="flex flex-col gap-1 rounded-md border border-zinc-200 bg-zinc-50 p-3 text-sm dark:border-zinc-800 dark:bg-zinc-950/40"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-200 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {index + 1}
            </span>
            <span className="font-medium text-zinc-800 dark:text-zinc-200">{t(`actions.${step.action}`)}</span>
          </div>
          <div className="flex flex-col gap-0.5 pl-7 text-xs text-zinc-600 dark:text-zinc-400">
            {"selector" in step && (
              <span>
                {t("fields.selector")}: <span className="font-mono">{step.selector}</span>
              </span>
            )}
            {"url" in step && (
              <span>
                {t("fields.url")}: <span className="font-mono">{step.url}</span>
              </span>
            )}
            {"value" in step && (
              <span>
                {t("fields.value")}: <span className="font-mono">{step.value}</span>
              </span>
            )}
            {"text" in step && (
              <span>
                {t("fields.text")}: <span className="font-mono">{step.text}</span>
              </span>
            )}
            {"timeoutMs" in step && (
              <span>
                {t("fields.timeoutMs")}: <span className="font-mono">{step.timeoutMs}</span>
              </span>
            )}
            {step.description && <span>{step.description}</span>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function TagAssignmentSection({ test, onSaved }: { test: TestWithTags; onSaved: () => void }) {
  const t = useTranslations("testDetail");

  const {
    data: projectTags,
    loading,
    error,
    reload,
  } = useApiResource<Tag[]>(() => api.get<Tag[]>(`/projects/${test.project_id}/tags`), [test.project_id]);

  const [selected, setSelected] = useState<Set<string>>(new Set(test.tags.map((tag) => tag.id)));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  function toggle(tagId: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(tagId)) next.delete(tagId);
      else next.add(tagId);
      return next;
    });
  }

  async function handleSave() {
    setSaving(true);
    setSaveError(null);
    try {
      await api.put(`/tests/${test.id}/tags`, { tag_ids: Array.from(selected) });
      onSaved();
    } catch (error) {
      setSaveError(error instanceof ApiError ? error.message : t("errors.generic"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">{t("tagsSection.title")}</h2>

      {loading && <LoadingState label={t("tagsSection.loading")} />}
      {!loading && error && (
        <ErrorState
          title={t("tagsSection.error")}
          message={error.message}
          retryLabel={t("error.retry")}
          onRetry={reload}
        />
      )}
      {!loading && !error && projectTags && projectTags.length === 0 && (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">{t("tagsSection.empty")}</p>
      )}

      {!loading && !error && projectTags && projectTags.length > 0 && (
        <>
          <div className="flex flex-wrap gap-2">
            {projectTags.map((tag) => {
              const isSelected = selected.has(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggle(tag.id)}
                  className="rounded-full border px-3 py-1 text-xs font-medium transition-colors"
                  style={
                    isSelected
                      ? { backgroundColor: tag.color, borderColor: tag.color, color: "#fff" }
                      : { borderColor: tag.color, color: tag.color, backgroundColor: `${tag.color}1a` }
                  }
                >
                  {tag.name}
                </button>
              );
            })}
          </div>

          {saveError && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
              {saveError}
            </p>
          )}

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="w-fit rounded-md bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            {saving ? t("tagsSection.saving") : t("tagsSection.save")}
          </button>
        </>
      )}
    </section>
  );
}
