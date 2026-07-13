"use client";

import { useTranslations } from "next-intl";
import type { EnvironmentVariables } from "@qratix/shared";

const MASKED_SENTINEL = "***";

export interface VariableRow {
  /** Client-only row identity for React keys / add-remove — never sent to the API. */
  id: string;
  key: string;
  value: string;
  secret: boolean;
  /**
   * True for rows loaded from the server as an already-masked secret
   * ('***'). The backend PATCH contract (mask-variables.ts /
   * environments.service.ts `reconcileVariables`) preserves the stored
   * secret only when it receives back exactly {value: '***', secret: true}
   * unchanged — so for these rows we lock the secret checkbox until the
   * user actually edits the value, to avoid ever persisting the literal
   * string '***' as a real value.
   */
  maskedOriginal: boolean;
}

let rowIdCounter = 0;
function nextRowId(): string {
  rowIdCounter += 1;
  return `row-${rowIdCounter}`;
}

export function variablesToRows(variables: EnvironmentVariables): VariableRow[] {
  return Object.entries(variables).map(([key, variable]) => ({
    id: nextRowId(),
    key,
    value: variable.value,
    secret: variable.secret,
    maskedOriginal: variable.secret && variable.value === MASKED_SENTINEL,
  }));
}

export function rowsToVariables(rows: VariableRow[]): EnvironmentVariables {
  const variables: EnvironmentVariables = {};
  for (const row of rows) {
    const key = row.key.trim();
    if (!key) continue;
    variables[key] = { value: row.value, secret: row.secret };
  }
  return variables;
}

export function emptyRow(): VariableRow {
  return { id: nextRowId(), key: "", value: "", secret: false, maskedOriginal: false };
}

interface VariablesEditorProps {
  rows: VariableRow[];
  onChange: (rows: VariableRow[]) => void;
}

export function VariablesEditor({ rows, onChange }: VariablesEditorProps) {
  const t = useTranslations("environments.variablesEditor");

  function updateRow(id: string, patch: Partial<VariableRow>) {
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function removeRow(id: string) {
    onChange(rows.filter((row) => row.id !== id));
  }

  function addRow() {
    onChange([...rows, emptyRow()]);
  }

  return (
    <div className="flex flex-col gap-2">
      {rows.length === 0 && <p className="text-xs text-zinc-500 dark:text-zinc-400">{t("none")}</p>}

      {rows.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-[1fr_1fr_auto_auto] gap-2 px-1 text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            <span>{t("key")}</span>
            <span>{t("value")}</span>
            <span>{t("secret")}</span>
            <span className="sr-only">{t("remove")}</span>
          </div>

          {rows.map((row) => (
            <div key={row.id} className="grid grid-cols-[1fr_1fr_auto_auto] items-center gap-2">
              <input
                value={row.key}
                onChange={(e) => updateRow(row.id, { key: e.target.value })}
                placeholder={t("keyPlaceholder")}
                className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
              />
              <input
                value={row.value}
                onChange={(e) => updateRow(row.id, { value: e.target.value, maskedOriginal: false })}
                placeholder={t("valuePlaceholder")}
                type={row.secret && row.maskedOriginal ? "password" : "text"}
                title={row.maskedOriginal ? t("maskedHint") : undefined}
                className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
              />
              <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                <input
                  type="checkbox"
                  checked={row.secret}
                  disabled={row.maskedOriginal}
                  onChange={(e) => updateRow(row.id, { secret: e.target.checked })}
                />
                {t("secret")}
              </label>
              <button
                type="button"
                onClick={() => removeRow(row.id)}
                className="text-xs font-medium text-red-600 hover:underline dark:text-red-400"
              >
                {t("remove")}
              </button>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={addRow}
        className="mt-1 w-fit rounded-md border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
      >
        {t("add")}
      </button>
    </div>
  );
}
