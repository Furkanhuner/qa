"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { z } from "zod";
import { UiPlanSchema, type ElementInventory, type UiPlan } from "@qratix/shared";
import { api, ApiError } from "@/lib/api";
import { useApiResource } from "@/lib/useApiResource";
import { ErrorState, LoadingState } from "./StateViews";
import { PlanStepEditor } from "./PlanStepEditor";

/**
 * Mirrors apps/api's AnalyzerService.InventorySummary (id, project_id, url,
 * element_count, captured_at — no `elements` payload). That interface lives
 * in the backend, not @qratix/shared, so it's re-declared locally for this
 * read-only list request.
 */
interface InventoryListItem {
  id: string;
  project_id: string;
  url: string;
  element_count: number;
  captured_at: string;
}

export interface TestPlanEditorProps {
  projectId: string;
  initialPlan: UiPlan;
  onCancel: () => void;
  onSave: (plan: UiPlan) => Promise<void>;
}

/**
 * Edit mode for an already-saved test's plan (Slice 6 test detail "edit"
 * button; reused as-is by Slice 8's re-run editing per the PlanStepEditor
 * contract). A saved test has no stored inventory_id (plans are
 * execution-only — Section 9.4), so selector-dropdown data (invariant 1)
 * has to be re-sourced here: pick a previous inventory snapshot or capture
 * a fresh one before editing selectors.
 */
export function TestPlanEditor({ projectId, initialPlan, onCancel, onSave }: TestPlanEditorProps) {
  const t = useTranslations("planEditor");
  const tCommon = useTranslations("common");

  const [plan, setPlan] = useState<UiPlan>(initialPlan);
  const [issues, setIssues] = useState<z.ZodIssue[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const {
    data: inventories,
    loading: inventoriesLoading,
    error: inventoriesError,
    reload: reloadInventories,
  } = useApiResource<InventoryListItem[]>(
    () => api.get<InventoryListItem[]>(`/projects/${projectId}/inventories`),
    [projectId],
  );

  const [selectedInventory, setSelectedInventory] = useState<ElementInventory | null>(null);
  const [loadingInventory, setLoadingInventory] = useState(false);
  const [inventoryError, setInventoryError] = useState<string | null>(null);

  const [analyzeUrl, setAnalyzeUrl] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  async function selectInventory(id: string) {
    setLoadingInventory(true);
    setInventoryError(null);
    try {
      const full = await api.get<ElementInventory>(`/inventories/${id}`);
      setSelectedInventory(full);
    } catch (error) {
      setInventoryError(error instanceof ApiError ? error.message : t("inventoryPicker.errors.generic"));
    } finally {
      setLoadingInventory(false);
    }
  }

  async function runAnalyze() {
    setAnalyzing(true);
    setAnalyzeError(null);
    try {
      const result = await api.post<ElementInventory>(`/projects/${projectId}/analyze`, {
        url: analyzeUrl.trim() ? analyzeUrl.trim() : undefined,
      });
      setSelectedInventory(result);
      reloadInventories();
    } catch (error) {
      setAnalyzeError(error instanceof ApiError ? error.message : t("inventoryPicker.errors.generic"));
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSave() {
    const check = UiPlanSchema.safeParse(plan);
    if (!check.success) {
      setIssues(check.error.issues);
      setSaveError(t("errors.invalidPlan"));
      return;
    }
    setIssues([]);
    setSaveError(null);
    setSaving(true);
    try {
      await onSave(check.data);
    } catch (error) {
      setSaveError(error instanceof ApiError ? error.message : t("errors.generic"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-lg border border-dashed border-zinc-300 p-4 dark:border-zinc-700">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">{t("inventoryPicker.heading")}</h3>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{t("inventoryPicker.hint")}</p>

        {inventoriesLoading && <LoadingState label={t("inventoryPicker.loading")} />}
        {!inventoriesLoading && inventoriesError && (
          <ErrorState
            title={t("inventoryPicker.errors.list")}
            message={inventoriesError.message}
            retryLabel={tCommon("actions.retry")}
            onRetry={reloadInventories}
          />
        )}
        {!inventoriesLoading && !inventoriesError && inventories && inventories.length > 0 && (
          <div className="mt-2 flex max-h-40 flex-col gap-1 overflow-y-auto">
            {inventories.map((inv) => (
              <button
                key={inv.id}
                type="button"
                onClick={() => void selectInventory(inv.id)}
                className={`flex items-center justify-between rounded-md border px-3 py-2 text-left text-xs ${
                  selectedInventory?.id === inv.id
                    ? "border-zinc-900 dark:border-zinc-100"
                    : "border-zinc-200 dark:border-zinc-800"
                }`}
              >
                <span className="truncate">{inv.url}</span>
                <span className="ml-2 shrink-0 text-zinc-400">
                  {t("inventoryPicker.elementCount", { count: inv.element_count })}
                </span>
              </button>
            ))}
          </div>
        )}
        {!inventoriesLoading && !inventoriesError && inventories && inventories.length === 0 && (
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{t("inventoryPicker.empty")}</p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            value={analyzeUrl}
            onChange={(e) => setAnalyzeUrl(e.target.value)}
            placeholder={t("inventoryPicker.urlPlaceholder")}
            className="flex-1 rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
          <button
            type="button"
            onClick={() => void runAnalyze()}
            disabled={analyzing}
            className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
          >
            {analyzing ? t("inventoryPicker.analyzing") : t("inventoryPicker.analyzeNew")}
          </button>
        </div>
        {analyzeError && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{analyzeError}</p>}
        {loadingInventory && <LoadingState label={t("inventoryPicker.loadingOne")} />}
        {inventoryError && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{inventoryError}</p>}
        {selectedInventory && (
          <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">
            {t("inventoryPicker.selected", { count: selectedInventory.elements.length })}
          </p>
        )}
      </div>

      <PlanStepEditor plan={plan} onChange={setPlan} inventoryElements={selectedInventory?.elements ?? []} issues={issues} />

      {saveError && (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
          {saveError}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="inline-flex items-center rounded-md bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          {saving ? t("saving") : t("save")}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md px-3.5 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
        >
          {tCommon("actions.cancel")}
        </button>
      </div>
    </div>
  );
}
