"use client";

import { type FormEvent, useState } from "react";
import { useTranslations } from "next-intl";
import { CreateEnvironmentSchema } from "@qratix/shared";
import type { Environment } from "@qratix/shared";
import { api, ApiError } from "@/lib/api";
import { emptyRow, rowsToVariables, variablesToRows, VariablesEditor, type VariableRow } from "./VariablesEditor";

type FieldName = "name" | "base_url_override";
type FieldErrors = Partial<Record<FieldName, string>>;

interface EnvironmentFormProps {
  projectId: string;
  environment?: Environment;
  onCancel: () => void;
  onSaved: (environment: Environment) => void;
}

export function EnvironmentForm({ projectId, environment, onCancel, onSaved }: EnvironmentFormProps) {
  const t = useTranslations("environments");
  const tCommon = useTranslations("common");
  const isEdit = Boolean(environment);

  const [name, setName] = useState(environment?.name ?? "");
  const [baseUrlOverride, setBaseUrlOverride] = useState(environment?.base_url_override ?? "");
  const [rows, setRows] = useState<VariableRow[]>(
    environment ? variablesToRows(environment.variables) : [emptyRow()],
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitError(null);

    const payload = {
      name: name.trim(),
      base_url_override: baseUrlOverride.trim() ? baseUrlOverride.trim() : undefined,
      variables: rowsToVariables(rows),
    };

    const result = CreateEnvironmentSchema.safeParse(payload);
    if (!result.success) {
      const errors: FieldErrors = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        if (field === "name") errors.name = t("form.errors.name");
        if (field === "base_url_override") errors.base_url_override = t("form.errors.baseUrlOverride");
      }
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);

    try {
      const saved = environment
        ? await api.patch<Environment>(`/environments/${environment.id}`, result.data)
        : await api.post<Environment>(`/projects/${projectId}/environments`, result.data);
      onSaved(saved);
    } catch (error) {
      setSubmitError(error instanceof ApiError ? error.message : t("errors.submitFailed"));
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-col gap-4 rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
        {isEdit ? t("form.editTitle") : t("form.createTitle")}
      </h3>

      <div className="flex flex-col gap-1">
        <label htmlFor="env-name" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          {t("form.name.label")}
        </label>
        <input
          id="env-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("form.name.placeholder")}
          className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        />
        {fieldErrors.name && <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.name}</p>}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="env-base-url-override" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          {t("form.baseUrlOverride.label")}
        </label>
        <input
          id="env-base-url-override"
          value={baseUrlOverride}
          onChange={(e) => setBaseUrlOverride(e.target.value)}
          placeholder={t("form.baseUrlOverride.placeholder")}
          className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        />
        <p className="text-xs text-zinc-500 dark:text-zinc-400">{t("form.baseUrlOverride.hint")}</p>
        {fieldErrors.base_url_override && (
          <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.base_url_override}</p>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{t("form.variablesLabel")}</span>
        <VariablesEditor rows={rows} onChange={setRows} />
      </div>

      {submitError && (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
          {submitError}
        </p>
      )}

      <div className="flex items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center rounded-md bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          {submitting ? t("form.saving") : t("form.save")}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md px-3.5 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
        >
          {tCommon("actions.cancel")}
        </button>
      </div>
    </form>
  );
}
