"use client";

import type { ReactNode } from "react";

/**
 * Shared loading/error/empty presentational states used by every data page
 * (dashboard stats, projects list, project detail, environments). Keeping
 * these in one place means the "empty/loading/error state required" rule
 * (frontend-implementer spec) is enforced consistently rather than
 * reinvented per page.
 */

export function LoadingState({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center gap-2 py-10 text-sm text-zinc-500 dark:text-zinc-400">
      <span
        aria-hidden
        className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-600 dark:border-zinc-700 dark:border-t-zinc-300"
      />
      {label}
    </div>
  );
}

export function ErrorState({
  title,
  message,
  retryLabel,
  onRetry,
}: {
  title: string;
  message?: string;
  retryLabel: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-4 text-sm dark:border-red-900/50 dark:bg-red-950/30">
      <div>
        <p className="font-medium text-red-800 dark:text-red-300">{title}</p>
        {message && <p className="mt-1 text-red-700/80 dark:text-red-400/80">{message}</p>}
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-transparent dark:text-red-300 dark:hover:bg-red-950/50"
      >
        {retryLabel}
      </button>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-zinc-300 px-6 py-12 text-center dark:border-zinc-700">
      <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{title}</p>
      {description && <p className="max-w-sm text-sm text-zinc-500 dark:text-zinc-400">{description}</p>}
      {action}
    </div>
  );
}
