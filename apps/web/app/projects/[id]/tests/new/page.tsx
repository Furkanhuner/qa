"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { z } from "zod";
import {
  AnalyzeRequestSchema,
  CreateTestDefinitionSchema,
  SLUG_PATTERN,
  UiPlanSchema,
  type ElementInventory,
  type UiPlan,
} from "@qratix/shared";
import { api, ApiError } from "@/lib/api";
import { slugify } from "@/lib/slugify";
import { LoadingState } from "@/components/StateViews";
import { PlanStepEditor } from "@/components/PlanStepEditor";

type Phase = "form" | "analyzing" | "inventory" | "generating" | "approve" | "saving";

const RETRY_OPTIONS = [0, 1, 2] as const;

export default function NewTestPage() {
  // useSearchParams (suggestion prefill) requires a Suspense boundary at build time.
  return (
    <Suspense>
      <NewTestWizard />
    </Suspense>
  );
}

function NewTestWizard() {
  const { id: projectId } = useParams<{ id: string }>();
  const router = useRouter();
  const locale = useLocale();
  const searchParams = useSearchParams();
  const t = useTranslations("testWizard");
  const tCommon = useTranslations("common");

  const [phase, setPhase] = useState<Phase>("form");

  // Step 1 — instruction + test metadata ("instruction" query param arrives
  // from a clicked suggestion — spec Section 3, module 3)
  const [instruction, setInstruction] = useState(() => searchParams.get("instruction") ?? "");
  const [urlOverride, setUrlOverride] = useState("");
  const [title, setTitle] = useState("");
  const [key, setKey] = useState("");
  const [keyTouched, setKeyTouched] = useState(false);
  const [retries, setRetries] = useState<0 | 1 | 2>(0);
  const [formErrors, setFormErrors] = useState<Partial<Record<"instruction" | "title" | "key" | "url", string>>>({});

  // Step 2 — analyze
  const [inventory, setInventory] = useState<ElementInventory | null>(null);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  // Step 3 — plan generation
  const [plan, setPlan] = useState<UiPlan | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planIssues, setPlanIssues] = useState<z.ZodIssue[]>([]);

  // Step 5 — save
  const [saveError, setSaveError] = useState<string | null>(null);

  function handleTitleChange(value: string) {
    setTitle(value);
    if (!keyTouched) {
      setKey(slugify(value));
    }
  }

  function validateForm(): boolean {
    const errors: typeof formErrors = {};
    if (!instruction.trim()) errors.instruction = t("form.errors.instruction");
    if (!title.trim()) errors.title = t("form.errors.title");
    if (!SLUG_PATTERN.test(key.trim())) errors.key = t("form.errors.key");
    if (urlOverride.trim()) {
      const check = AnalyzeRequestSchema.safeParse({ url: urlOverride.trim() });
      if (!check.success) errors.url = t("form.errors.url");
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function runAnalyze() {
    setAnalyzeError(null);
    setPhase("analyzing");
    try {
      const result = await api.post<ElementInventory>(`/projects/${projectId}/analyze`, {
        url: urlOverride.trim() ? urlOverride.trim() : undefined,
      });
      setInventory(result);
      setPhase("inventory");
    } catch (error) {
      setAnalyzeError(error instanceof ApiError ? error.message : t("errors.generic"));
      setPhase("form");
    }
  }

  function handleAnalyzeClick() {
    if (!validateForm()) return;
    void runAnalyze();
  }

  async function runGeneratePlan(currentInventory: ElementInventory) {
    setPlanError(null);
    setPlanIssues([]);
    setPhase("generating");
    try {
      const result = await api.post<{ plan: UiPlan; provider: string; inventory_id: string }>(
        `/projects/${projectId}/plan`,
        { instruction: instruction.trim(), inventory_id: currentInventory.id, locale },
      );
      setPlan(result.plan);
      setPhase("approve");
    } catch (error) {
      setPlanError(error instanceof ApiError ? error.message : t("errors.generic"));
      setPhase("inventory");
    }
  }

  function handleGeneratePlanClick() {
    if (!inventory) return;
    void runGeneratePlan(inventory);
  }

  function handleRegenerateClick() {
    if (!inventory) return;
    void runGeneratePlan(inventory);
  }

  async function handleSave() {
    if (!plan) return;

    const planCheck = UiPlanSchema.safeParse(plan);
    if (!planCheck.success) {
      setPlanIssues(planCheck.error.issues);
      setSaveError(t("errors.invalidPlan"));
      return;
    }
    setPlanIssues([]);

    const payload = {
      key: key.trim(),
      title: title.trim(),
      type: "ui" as const,
      instruction: instruction.trim(),
      plan: planCheck.data,
      retries,
    };

    const dtoCheck = CreateTestDefinitionSchema.safeParse(payload);
    if (!dtoCheck.success) {
      setSaveError(dtoCheck.error.issues.map((issue) => issue.message).join("; "));
      return;
    }

    setSaveError(null);
    setPhase("saving");
    try {
      const created = await api.post<{ id: string }>(`/projects/${projectId}/tests`, dtoCheck.data);
      router.push(`/tests/${created.id}`);
    } catch (error) {
      setSaveError(error instanceof ApiError ? error.message : t("errors.generic"));
      setPhase("approve");
    }
  }

  const stepNumber = useMemo(() => {
    if (phase === "form") return 1;
    if (phase === "analyzing" || phase === "inventory") return 2;
    if (phase === "generating") return 3;
    return 4;
  }, [phase]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <div className="flex items-center justify-between">
        <div>
          <Link
            href={`/projects/${projectId}`}
            className="w-fit text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
          >
            &larr; {t("back")}
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">{t("title")}</h1>
        </div>
        <p className="text-xs font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
          {t("stepIndicator", { step: stepNumber, total: 4 })}
        </p>
      </div>

      {/* Step 1: instruction + metadata */}
      {phase === "form" && (
        <div className="flex flex-col gap-4 rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">{t("form.heading")}</h2>

          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{t("form.typeLabel")}</span>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-2 rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-800 dark:border-zinc-700 dark:text-zinc-100">
                <input type="radio" name="test-type" checked readOnly />
                {t("form.type.ui")}
              </label>
              <label className="inline-flex items-center gap-2 rounded-md border border-dashed border-zinc-300 px-3 py-1.5 text-sm text-zinc-400 dark:border-zinc-700 dark:text-zinc-600">
                <input type="radio" name="test-type" disabled />
                {t("form.type.api")} <span className="text-xs">({t("form.phase2Hint")})</span>
              </label>
              <label className="inline-flex items-center gap-2 rounded-md border border-dashed border-zinc-300 px-3 py-1.5 text-sm text-zinc-400 dark:border-zinc-700 dark:text-zinc-600">
                <input type="radio" name="test-type" disabled />
                {t("form.type.manual")} <span className="text-xs">({t("form.phase2Hint")})</span>
              </label>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="test-instruction" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              {t("form.instruction.label")}
            </label>
            <textarea
              id="test-instruction"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder={t("form.instruction.placeholder")}
              rows={4}
              className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
            />
            {formErrors.instruction && (
              <p className="text-xs text-red-600 dark:text-red-400">{formErrors.instruction}</p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="test-url-override" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              {t("form.urlOverride.label")}
            </label>
            <input
              id="test-url-override"
              value={urlOverride}
              onChange={(e) => setUrlOverride(e.target.value)}
              placeholder={t("form.urlOverride.placeholder")}
              className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
            />
            <p className="text-xs text-zinc-500 dark:text-zinc-400">{t("form.urlOverride.hint")}</p>
            {formErrors.url && <p className="text-xs text-red-600 dark:text-red-400">{formErrors.url}</p>}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="test-title" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                {t("form.testTitle.label")}
              </label>
              <input
                id="test-title"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder={t("form.testTitle.placeholder")}
                className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
              />
              {formErrors.title && <p className="text-xs text-red-600 dark:text-red-400">{formErrors.title}</p>}
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="test-key" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                {t("form.key.label")}
              </label>
              <input
                id="test-key"
                value={key}
                onChange={(e) => {
                  setKeyTouched(true);
                  setKey(e.target.value);
                }}
                placeholder={t("form.key.placeholder")}
                className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
              />
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{t("form.key.hint")}</p>
              {formErrors.key && <p className="text-xs text-red-600 dark:text-red-400">{formErrors.key}</p>}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="test-retries" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              {t("form.retries.label")}
            </label>
            <select
              id="test-retries"
              value={retries}
              onChange={(e) => setRetries(Number(e.target.value) as 0 | 1 | 2)}
              className="w-32 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
            >
              {RETRY_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          {analyzeError && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
              {analyzeError}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleAnalyzeClick}
              className="inline-flex items-center rounded-md bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {t("form.analyzeButton")}
            </button>
            <Link
              href={`/projects/${projectId}`}
              className="rounded-md px-3.5 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
            >
              {tCommon("actions.cancel")}
            </Link>
          </div>
        </div>
      )}

      {/* Step 2: analyzing */}
      {phase === "analyzing" && (
        <div className="rounded-lg border border-zinc-200 bg-white p-8 dark:border-zinc-800 dark:bg-zinc-900">
          <LoadingState label={t("analyzing.label")} />
          <p className="mt-1 text-center text-xs text-zinc-500 dark:text-zinc-400">{t("analyzing.hint")}</p>
        </div>
      )}

      {/* Step 2b: inventory ready, offer plan generation */}
      {phase === "inventory" && inventory && (
        <div className="flex flex-col gap-4 rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">{t("inventory.heading")}</h2>
          <InventorySummary inventory={inventory} />

          {planError && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
              {planError}
            </p>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleGeneratePlanClick}
              className="inline-flex items-center rounded-md bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {t("inventory.generateButton")}
            </button>
            <button
              type="button"
              onClick={() => setPhase("form")}
              className="rounded-md px-3.5 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
            >
              {t("inventory.backButton")}
            </button>
          </div>
        </div>
      )}

      {/* Step 3: generating */}
      {phase === "generating" && (
        <div className="rounded-lg border border-zinc-200 bg-white p-8 dark:border-zinc-800 dark:bg-zinc-900">
          <LoadingState label={t("generating.label")} />
        </div>
      )}

      {/* Step 4: approval + step editor */}
      {phase === "approve" && plan && inventory && (
        <div className="flex flex-col gap-4 rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">{t("approve.heading")}</h2>
            <button
              type="button"
              onClick={handleRegenerateClick}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              {t("approve.regenerate")}
            </button>
          </div>

          <p className="text-xs text-zinc-500 dark:text-zinc-400">{t("approve.hint")}</p>

          <PlanStepEditor plan={plan} onChange={setPlan} inventoryElements={inventory.elements} issues={planIssues} />

          {saveError && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
              {saveError}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void handleSave()}
              className="inline-flex items-center rounded-md bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {t("approve.saveButton")}
            </button>
            <button
              type="button"
              onClick={() => setPhase("inventory")}
              className="rounded-md px-3.5 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
            >
              {tCommon("actions.back")}
            </button>
          </div>
        </div>
      )}

      {/* Step 5: saving */}
      {phase === "saving" && (
        <div className="rounded-lg border border-zinc-200 bg-white p-8 dark:border-zinc-800 dark:bg-zinc-900">
          <LoadingState label={t("saving.label")} />
        </div>
      )}
    </div>
  );
}

function InventorySummary({ inventory }: { inventory: ElementInventory }) {
  const t = useTranslations("testWizard");

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t("inventory.elementCount", { count: inventory.elements.length })} &middot; {inventory.url}
      </p>
      <div className="max-h-64 overflow-y-auto rounded-md border border-zinc-200 p-2 dark:border-zinc-800">
        {inventory.elements.length === 0 && (
          <p className="p-2 text-xs text-zinc-500 dark:text-zinc-400">{t("inventory.noElements")}</p>
        )}
        <div className="flex flex-wrap gap-1.5">
          {inventory.elements.map((el, i) => (
            <span
              key={`${el.selector}-${i}`}
              className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              title={el.selector}
            >
              {el.selector}
              {(el.text || el.role) && <span className="text-zinc-400"> &mdash; {el.text || el.role}</span>}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
