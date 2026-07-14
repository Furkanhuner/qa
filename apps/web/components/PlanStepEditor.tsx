"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { z } from "zod";
import { DEFAULT_WAIT_FOR_TIMEOUT_MS, type InventoryElement, type UiAction, type UiPlan, type UiStep } from "@qratix/shared";

/**
 * The plan approval + step editor (invariant 7 — a plan is always shown and
 * editable before execution). Reused by:
 *  - the test creation wizard (app/projects/[id]/tests/new/page.tsx)
 *  - the test detail page's "edit plan" mode (app/tests/[id]/page.tsx)
 *  - (Slice 8) re-run editing
 *
 * Invariant 1: the AI/user never free-types a selector — every selector
 * field is a <select> populated ONLY from `inventoryElements`.
 */

const UI_ACTIONS: UiAction[] = [
  "navigate",
  "fill",
  "click",
  "select",
  "hover",
  "waitFor",
  "assertVisible",
  "assertText",
  "assertUrl",
];

const SELECTOR_ACTIONS = new Set<UiAction>([
  "fill",
  "click",
  "select",
  "hover",
  "waitFor",
  "assertVisible",
  "assertText",
]);

function defaultStepForAction(action: UiAction, defaultSelector: string): UiStep {
  switch (action) {
    case "navigate":
      return { action: "navigate", url: "" };
    case "fill":
      return { action: "fill", selector: defaultSelector, value: "" };
    case "click":
      return { action: "click", selector: defaultSelector };
    case "select":
      return { action: "select", selector: defaultSelector, value: "" };
    case "hover":
      return { action: "hover", selector: defaultSelector };
    case "waitFor":
      return { action: "waitFor", selector: defaultSelector, timeoutMs: DEFAULT_WAIT_FOR_TIMEOUT_MS };
    case "assertVisible":
      return { action: "assertVisible", selector: defaultSelector };
    case "assertText":
      return { action: "assertText", selector: defaultSelector, text: "" };
    case "assertUrl":
      return { action: "assertUrl", url: "" };
  }
}

function findIssue(issues: z.ZodIssue[] | undefined, path: (string | number)[]): string | undefined {
  if (!issues) return undefined;
  const hit = issues.find(
    (issue) => issue.path.length === path.length && issue.path.every((segment, i) => segment === path[i]),
  );
  return hit?.message;
}

function formatElementLabel(el: InventoryElement): string {
  const descriptor = el.text || el.placeholder || el.role || el.name || el.tag || "";
  return descriptor ? `${el.selector} — ${descriptor}` : el.selector;
}

export interface PlanStepEditorProps {
  plan: UiPlan;
  onChange: (plan: UiPlan) => void;
  inventoryElements: InventoryElement[];
  /** zod issues from UiPlanSchema.safeParse(plan), shown inline next to the relevant field. */
  issues?: z.ZodIssue[];
}

export function PlanStepEditor({ plan, onChange, inventoryElements, issues }: PlanStepEditorProps) {
  const t = useTranslations("planEditor");
  const [newAction, setNewAction] = useState<UiAction>("click");

  const defaultSelector = inventoryElements[0]?.selector ?? "";
  const targetIssue = findIssue(issues, ["target"]);
  const stepsIssue = findIssue(issues, ["steps"]);

  function updateStep(index: number, next: UiStep) {
    onChange({ ...plan, steps: plan.steps.map((s, i) => (i === index ? next : s)) });
  }

  function removeStep(index: number) {
    onChange({ ...plan, steps: plan.steps.filter((_, i) => i !== index) });
  }

  function moveStep(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= plan.steps.length) return;
    const steps = [...plan.steps];
    const tmp = steps[index];
    steps[index] = steps[target];
    steps[target] = tmp;
    onChange({ ...plan, steps });
  }

  function addStep() {
    onChange({ ...plan, steps: [...plan.steps, defaultStepForAction(newAction, defaultSelector)] });
  }

  const addDisabled = SELECTOR_ACTIONS.has(newAction) && inventoryElements.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="plan-target" className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          {t("target.label")}
        </label>
        <input
          id="plan-target"
          value={plan.target}
          onChange={(e) => onChange({ ...plan, target: e.target.value })}
          placeholder={t("target.placeholder")}
          className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        />
        {targetIssue && <p className="text-xs text-red-600 dark:text-red-400">{targetIssue}</p>}
      </div>

      {stepsIssue && (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
          {stepsIssue}
        </p>
      )}

      <div className="flex flex-col gap-3">
        {plan.steps.map((step, index) => (
          <StepRow
            key={index}
            index={index}
            step={step}
            total={plan.steps.length}
            inventoryElements={inventoryElements}
            issues={issues}
            onChangeAction={(action) => updateStep(index, defaultStepForAction(action, defaultSelector))}
            onChangeStep={(next) => updateStep(index, next)}
            onRemove={() => removeStep(index)}
            onMove={(direction) => moveStep(index, direction)}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-zinc-300 p-3 dark:border-zinc-700">
        <label htmlFor="new-step-action" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
          {t("addStep.actionLabel")}
        </label>
        <select
          id="new-step-action"
          value={newAction}
          onChange={(e) => setNewAction(e.target.value as UiAction)}
          className="rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        >
          {UI_ACTIONS.map((action) => (
            <option key={action} value={action}>
              {t(`actions.${action}`)}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={addStep}
          disabled={addDisabled}
          className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
        >
          {t("addStep.add")}
        </button>
        {inventoryElements.length === 0 && (
          <p className="w-full text-xs text-zinc-500 dark:text-zinc-400">{t("addStep.noElements")}</p>
        )}
      </div>
    </div>
  );
}

function SelectorPicker({
  value,
  options,
  onChange,
}: {
  value: string;
  options: InventoryElement[];
  onChange: (selector: string) => void;
}) {
  const t = useTranslations("planEditor");
  const known = options.some((el) => el.selector === value);

  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
    >
      {!value && (
        <option value="" disabled>
          {t("selectorPicker.placeholder")}
        </option>
      )}
      {!known && value && <option value={value}>{t("selectorPicker.notInInventory", { selector: value })}</option>}
      {options.map((el) => (
        <option key={el.selector} value={el.selector}>
          {formatElementLabel(el)}
        </option>
      ))}
    </select>
  );
}

interface StepRowProps {
  index: number;
  step: UiStep;
  total: number;
  inventoryElements: InventoryElement[];
  issues?: z.ZodIssue[];
  onChangeAction: (action: UiAction) => void;
  onChangeStep: (next: UiStep) => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
}

function StepRow({
  index,
  step,
  total,
  inventoryElements,
  issues,
  onChangeAction,
  onChangeStep,
  onRemove,
  onMove,
}: StepRowProps) {
  const t = useTranslations("planEditor");

  const selectorIssue = findIssue(issues, ["steps", index, "selector"]);
  const urlIssue = findIssue(issues, ["steps", index, "url"]);
  const valueIssue = findIssue(issues, ["steps", index, "value"]);
  const textIssue = findIssue(issues, ["steps", index, "text"]);
  const timeoutIssue = findIssue(issues, ["steps", index, "timeoutMs"]);

  function setDescription(description: string) {
    onChangeStep({ ...step, description: description || undefined } as UiStep);
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-100 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
            {index + 1}
          </span>
          <select
            value={step.action}
            onChange={(e) => onChangeAction(e.target.value as UiAction)}
            className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            {UI_ACTIONS.map((action) => (
              <option key={action} value={action}>
                {t(`actions.${action}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onMove(-1)}
            disabled={index === 0}
            aria-label={t("moveUp")}
            className="rounded px-2 py-1 text-xs hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
          >
            &uarr;
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            disabled={index === total - 1}
            aria-label={t("moveDown")}
            className="rounded px-2 py-1 text-xs hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
          >
            &darr;
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="rounded px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
          >
            {t("removeStep")}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {"selector" in step && (
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{t("fields.selector")}</label>
            <SelectorPicker
              value={step.selector}
              options={inventoryElements}
              onChange={(selector) => onChangeStep({ ...step, selector } as UiStep)}
            />
            {selectorIssue && <p className="text-xs text-red-600 dark:text-red-400">{selectorIssue}</p>}
          </div>
        )}

        {"url" in step && (
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{t("fields.url")}</label>
            <input
              value={step.url}
              onChange={(e) => onChangeStep({ ...step, url: e.target.value } as UiStep)}
              className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
            />
            {urlIssue && <p className="text-xs text-red-600 dark:text-red-400">{urlIssue}</p>}
          </div>
        )}

        {"value" in step && (
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{t("fields.value")}</label>
            <input
              value={step.value}
              onChange={(e) => onChangeStep({ ...step, value: e.target.value } as UiStep)}
              className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
            />
            {valueIssue && <p className="text-xs text-red-600 dark:text-red-400">{valueIssue}</p>}
          </div>
        )}

        {"text" in step && (
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{t("fields.text")}</label>
            <input
              value={step.text}
              onChange={(e) => onChangeStep({ ...step, text: e.target.value } as UiStep)}
              className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
            />
            {textIssue && <p className="text-xs text-red-600 dark:text-red-400">{textIssue}</p>}
          </div>
        )}

        {"timeoutMs" in step && (
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{t("fields.timeoutMs")}</label>
            <input
              type="number"
              min={1}
              value={step.timeoutMs}
              onChange={(e) => onChangeStep({ ...step, timeoutMs: Number(e.target.value) } as UiStep)}
              className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
            />
            {timeoutIssue && <p className="text-xs text-red-600 dark:text-red-400">{timeoutIssue}</p>}
          </div>
        )}

        <div className="flex flex-col gap-1 sm:col-span-2">
          <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{t("fields.description")}</label>
          <input
            value={step.description ?? ""}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("fields.descriptionPlaceholder")}
            className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
      </div>
    </div>
  );
}
