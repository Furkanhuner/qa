"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { useTranslations } from "next-intl";
import { CreateProjectSchema } from "@qratix/shared";
import type { Project } from "@qratix/shared";
import { api, ApiError } from "@/lib/api";

type FieldName = "name" | "base_url" | "openapi_source";
type FieldErrors = Partial<Record<FieldName, string>>;

const ERROR_KEY_BY_FIELD: Record<FieldName, string> = {
  name: "errors.name",
  base_url: "errors.baseUrl",
  openapi_source: "errors.openapiSource",
};

export default function NewProjectPage() {
  const t = useTranslations("projectForm");
  const tCommon = useTranslations("common");
  const router = useRouter();

  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [openapiSource, setOpenapiSource] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitError(null);

    const payload = {
      name: name.trim(),
      base_url: baseUrl.trim(),
      openapi_source: openapiSource.trim() ? openapiSource.trim() : undefined,
    };

    const result = CreateProjectSchema.safeParse(payload);
    if (!result.success) {
      const errors: FieldErrors = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        if (field === "name" || field === "base_url" || field === "openapi_source") {
          errors[field] = t(ERROR_KEY_BY_FIELD[field]);
        }
      }
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);

    try {
      const project = await api.post<Project>("/projects", result.data);
      router.push(`/projects/${project.id}`);
    } catch (error) {
      setSubmitError(error instanceof ApiError ? error.message : t("errors.submitFailed"));
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">{t("title")}</h1>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1">
          <label htmlFor="project-name" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            {t("name.label")}
          </label>
          <input
            id="project-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("name.placeholder")}
            className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
          {fieldErrors.name && <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.name}</p>}
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="project-base-url" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            {t("baseUrl.label")}
          </label>
          <input
            id="project-base-url"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder={t("baseUrl.placeholder")}
            className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
          {fieldErrors.base_url && <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.base_url}</p>}
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="project-openapi-source" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            {t("openapiSource.label")}
          </label>
          <textarea
            id="project-openapi-source"
            value={openapiSource}
            onChange={(e) => setOpenapiSource(e.target.value)}
            placeholder={t("openapiSource.placeholder")}
            rows={4}
            className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{t("openapiSource.hint")}</p>
          {fieldErrors.openapi_source && (
            <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.openapi_source}</p>
          )}
        </div>

        {submitError && (
          <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
            {submitError}
          </p>
        )}

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center rounded-md bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            {submitting ? t("submitting") : t("submit")}
          </button>
          <Link
            href="/projects"
            className="rounded-md px-3.5 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
          >
            {tCommon("actions.cancel")}
          </Link>
        </div>
      </form>
    </div>
  );
}
