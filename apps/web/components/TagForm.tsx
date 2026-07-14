"use client";

import { type FormEvent, useState } from "react";
import { useTranslations } from "next-intl";
import { CreateTagSchema } from "@qratix/shared";
import type { Tag } from "@qratix/shared";
import { api, ApiError } from "@/lib/api";

/** A small fixed palette so most users never need to type a hex code by hand. */
export const TAG_PALETTE = [
  "#EF4444",
  "#F97316",
  "#F59E0B",
  "#84CC16",
  "#10B981",
  "#06B6D4",
  "#3B82F6",
  "#8B5CF6",
  "#EC4899",
  "#6B7280",
] as const;

interface TagFormProps {
  projectId: string;
  tag?: Tag;
  onCancel: () => void;
  onSaved: (tag: Tag) => void;
}

export function TagForm({ projectId, tag, onCancel, onSaved }: TagFormProps) {
  const t = useTranslations("tags");
  const tCommon = useTranslations("common");
  const isEdit = Boolean(tag);

  const [name, setName] = useState(tag?.name ?? "");
  const [color, setColor] = useState(tag?.color ?? TAG_PALETTE[0]);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<"name" | "color", string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitError(null);

    const payload = { name: name.trim(), color };
    const result = CreateTagSchema.safeParse(payload);
    if (!result.success) {
      const errors: typeof fieldErrors = {};
      for (const issue of result.error.issues) {
        if (issue.path[0] === "name") errors.name = t("form.errors.name");
        if (issue.path[0] === "color") errors.color = t("form.errors.color");
      }
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);

    try {
      const saved = tag
        ? await api.patch<Tag>(`/tags/${tag.id}`, result.data)
        : await api.post<Tag>(`/projects/${projectId}/tags`, result.data);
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
        <label htmlFor="tag-name" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          {t("form.name.label")}
        </label>
        <input
          id="tag-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("form.name.placeholder")}
          className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        />
        {fieldErrors.name && <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.name}</p>}
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{t("form.color.label")}</span>
        <div className="flex flex-wrap items-center gap-2">
          {TAG_PALETTE.map((swatch) => (
            <button
              key={swatch}
              type="button"
              onClick={() => setColor(swatch)}
              aria-label={swatch}
              className={`h-7 w-7 rounded-full border-2 ${
                color.toLowerCase() === swatch.toLowerCase()
                  ? "border-zinc-900 dark:border-zinc-50"
                  : "border-transparent"
              }`}
              style={{ backgroundColor: swatch }}
            />
          ))}
          <input
            value={color}
            onChange={(e) => setColor(e.target.value)}
            placeholder="#RRGGBB"
            className="w-28 rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        {fieldErrors.color && <p className="text-xs text-red-600 dark:text-red-400">{fieldErrors.color}</p>}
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
          {submitting ? tCommon("actions.save") + "…" : tCommon("actions.save")}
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
