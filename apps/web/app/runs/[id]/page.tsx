"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { RunEventSchema, type RunEvent, type RunStep, type TestRun } from "@qratix/shared";
import { api, ApiError } from "@/lib/api";
import { useApiResource } from "@/lib/useApiResource";
import { ErrorState, LoadingState } from "@/components/StateViews";
import { RunStatusBadge, formatDuration } from "@/components/RunsSection";

type RunWithSteps = TestRun & { run_steps: RunStep[] };

/** Live step state assembled from SSE events before the DB rows exist. */
interface LiveStep {
  index: number;
  action: string;
  selector_or_url: string;
  status: "running" | "passed" | "failed";
  duration_ms?: number;
  error?: string;
}

const ACTIVE_STATUSES = new Set(["queued", "running"]);
const SUMMARY_POLL_INTERVAL_MS = 3000;
const SUMMARY_POLL_MAX_MS = 30000;

export default function RunDetailPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("runs");

  const { data: run, loading, error, reload } = useApiResource<RunWithSteps>(
    () => api.get<RunWithSteps>(`/runs/${id}`),
    [id],
  );

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      {loading && <LoadingState label={t("detail.loading")} />}
      {!loading && error && (
        <ErrorState title={t("detail.error")} message={error.message} retryLabel={t("errors.retry")} onRetry={reload} />
      )}
      {!loading && !error && run && <RunBody key={run.id + run.status} initialRun={run} onReload={reload} />}
    </div>
  );
}

function RunBody({ initialRun, onReload }: { initialRun: RunWithSteps; onReload: () => void }) {
  const t = useTranslations("runs");
  const isActive = ACTIVE_STATUSES.has(initialRun.status);

  const [liveSteps, setLiveSteps] = useState<Map<number, LiveStep>>(new Map());
  const [logs, setLogs] = useState<string[]>([]);
  const [finished, setFinished] = useState(!isActive);

  // Live stream while the run is active; polling fallback on stream error.
  useEffect(() => {
    if (!isActive) return;

    const base = process.env.NEXT_PUBLIC_API_URL ?? "";
    const source = new EventSource(`${base}/runs/${initialRun.id}/stream`);
    let pollTimer: ReturnType<typeof setInterval> | undefined;

    const handleEvent = (event: RunEvent) => {
      if (event.type === "step_started") {
        setLiveSteps((prev) => {
          const next = new Map(prev);
          next.set(event.index, {
            index: event.index,
            action: event.action,
            selector_or_url: event.selector_or_url,
            status: "running",
          });
          return next;
        });
      } else if (event.type === "step_finished") {
        setLiveSteps((prev) => {
          const next = new Map(prev);
          const existing = next.get(event.index);
          next.set(event.index, {
            index: event.index,
            action: existing?.action ?? "",
            selector_or_url: existing?.selector_or_url ?? "",
            status: event.status,
            duration_ms: event.duration_ms,
            error: event.error,
          });
          return next;
        });
      } else if (event.type === "log") {
        setLogs((prev) => [...prev, event.message]);
      } else if (event.type === "run_finished") {
        setFinished(true);
        source.close();
        onReload();
      }
    };

    source.onmessage = (message: MessageEvent<string>) => {
      try {
        const parsed = RunEventSchema.safeParse(JSON.parse(message.data));
        if (parsed.success) handleEvent(parsed.data);
      } catch {
        // unknown/garbled event — ignore
      }
    };

    source.onerror = () => {
      // Connection lost: fall back to polling until the run finishes.
      source.close();
      if (!pollTimer) {
        pollTimer = setInterval(async () => {
          try {
            const fresh = await api.get<RunWithSteps>(`/runs/${initialRun.id}`);
            if (!ACTIVE_STATUSES.has(fresh.status)) {
              clearInterval(pollTimer);
              setFinished(true);
              onReload();
            }
          } catch {
            // keep polling
          }
        }, SUMMARY_POLL_INTERVAL_MS);
      }
    };

    return () => {
      source.close();
      if (pollTimer) clearInterval(pollTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialRun.id, isActive]);

  const showLive = isActive && !finished;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={`/tests/${initialRun.definition_id}`}
        className="w-fit text-sm font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
      >
        &larr; {t("detail.back")}
      </Link>

      <RunHeader run={initialRun} live={showLive} />

      {showLive ? (
        <LiveStepList steps={liveSteps} logs={logs} />
      ) : (
        <FinalRunView run={initialRun} onReload={onReload} />
      )}
    </div>
  );
}

function RunHeader({ run, live }: { run: RunWithSteps; live: boolean }) {
  const t = useTranslations("runs");
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center gap-3">
        <RunStatusBadge status={live ? "running" : run.status} />
        <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">{formatDuration(run.duration_ms)}</span>
      </div>
      <div className="text-xs text-zinc-500 dark:text-zinc-400">
        {run.started_at ? new Date(run.started_at).toLocaleString() : t("history.notStarted")}
      </div>
      <ReRunButton run={run} />
    </div>
  );
}

function ReRunButton({ run }: { run: RunWithSteps }) {
  const t = useTranslations("runs");
  const locale = useLocale();
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reRun() {
    setStarting(true);
    setError(null);
    try {
      const next = await api.post<TestRun>(`/tests/${run.definition_id}/run`, {
        environment_id: run.environment_id,
        locale,
      });
      router.push(`/runs/${next.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("errors.generic"));
      setStarting(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void reRun()}
        disabled={starting}
        title={t("detail.reRunHint")}
        className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-950/40"
      >
        {starting ? t("detail.reRunning") : t("detail.reRun")}
      </button>
      {error && <span className="text-xs text-red-600 dark:text-red-400">{error}</span>}
    </div>
  );
}

function LiveStepList({ steps, logs }: { steps: Map<number, LiveStep>; logs: string[] }) {
  const t = useTranslations("runs");
  const ordered = Array.from(steps.values()).sort((a, b) => a.index - b.index);

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="flex items-center gap-2 text-lg font-medium text-zinc-900 dark:text-zinc-50">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-blue-500" aria-hidden />
        {t("live.title")}
      </h2>

      {ordered.length === 0 && <LoadingState label={t("live.waiting")} />}

      <ol className="flex flex-col gap-2">
        {ordered.map((step) => (
          <li
            key={step.index}
            className="flex items-start gap-3 rounded-md border border-zinc-200 bg-zinc-50 p-3 text-sm dark:border-zinc-800 dark:bg-zinc-950/40"
          >
            <StepStatusIcon status={step.status} />
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium text-zinc-800 dark:text-zinc-200">
                {step.index + 1}. {step.action}
              </span>
              <span className="truncate font-mono text-xs text-zinc-500 dark:text-zinc-400">
                {step.selector_or_url}
              </span>
              {step.duration_ms !== undefined && (
                <span className="text-xs text-zinc-500 dark:text-zinc-400">{formatDuration(step.duration_ms)}</span>
              )}
              {step.error && <span className="text-xs text-red-600 dark:text-red-400">{step.error}</span>}
            </div>
          </li>
        ))}
      </ol>

      {logs.length > 0 && (
        <div className="flex flex-col gap-1 rounded-md bg-zinc-100 p-3 dark:bg-zinc-950/60">
          {logs.map((log, i) => (
            <p key={i} className="font-mono text-xs text-zinc-600 dark:text-zinc-400">
              {log}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

function StepStatusIcon({ status }: { status: LiveStep["status"] }) {
  if (status === "running") {
    return (
      <span
        aria-hidden
        className="mt-0.5 h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600"
      />
    );
  }
  if (status === "passed") {
    return <span className="mt-0.5 shrink-0 text-green-600 dark:text-green-400">✓</span>;
  }
  return <span className="mt-0.5 shrink-0 text-red-600 dark:text-red-400">✗</span>;
}

function FinalRunView({ run, onReload }: { run: RunWithSteps; onReload: () => void }) {
  const t = useTranslations("runs");
  const [showSnapshotJson, setShowSnapshotJson] = useState(false);
  const [snapshotOpen, setSnapshotOpen] = useState(false);

  return (
    <>
      <AiSummaryCard run={run} onReload={onReload} />

      <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">{t("steps.title")}</h2>
        {run.run_steps.length === 0 && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">{t("steps.empty")}</p>
        )}
        <ol className="flex flex-col gap-2">
          {run.run_steps
            .slice()
            .sort((a, b) => a.index - b.index)
            .map((step) => (
              <li
                key={step.id}
                className="flex items-start justify-between gap-3 rounded-md border border-zinc-200 bg-zinc-50 p-3 text-sm dark:border-zinc-800 dark:bg-zinc-950/40"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <StepStatusIcon status={step.status === "passed" ? "passed" : "failed"} />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                      {step.index + 1}. {step.action}
                    </span>
                    <span className="truncate font-mono text-xs text-zinc-500 dark:text-zinc-400">
                      {step.selector_or_url}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {formatDuration(step.duration_ms)}
                    </span>
                    {step.error && <span className="text-xs text-red-600 dark:text-red-400">{step.error}</span>}
                  </div>
                </div>
                {step.screenshot_path && <ScreenshotButton runId={run.id} index={step.index} />}
              </li>
            ))}
        </ol>
      </section>

      {run.plan_snapshot && (
        <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setSnapshotOpen((v) => !v)}
            className="flex items-center justify-between text-left"
          >
            <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">{t("snapshot.title")}</h2>
            <span className="text-xs text-zinc-500">{snapshotOpen ? "▲" : "▼"}</span>
          </button>
          {snapshotOpen && (
            <>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{t("snapshot.templateNote")}</p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowSnapshotJson((v) => !v)}
                  className="text-xs font-medium text-zinc-600 hover:underline dark:text-zinc-400"
                >
                  {showSnapshotJson ? t("snapshot.hideJson") : t("snapshot.showJson")}
                </button>
              </div>
              {showSnapshotJson ? (
                <pre className="max-h-96 overflow-auto rounded-md bg-zinc-950 p-3 text-xs text-zinc-100 dark:bg-black">
                  {JSON.stringify(run.plan_snapshot, null, 2)}
                </pre>
              ) : (
                <ol className="flex flex-col gap-1 text-sm text-zinc-700 dark:text-zinc-300">
                  {run.plan_snapshot.steps.map((step, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-zinc-400">{i + 1}.</span>
                      <span className="font-medium">{step.action}</span>
                      <span className="truncate font-mono text-xs text-zinc-500">
                        {"selector" in step ? step.selector : "url" in step ? step.url : ""}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}

function AiSummaryCard({ run, onReload }: { run: RunWithSteps; onReload: () => void }) {
  const t = useTranslations("runs");
  const [timedOut, setTimedOut] = useState(false);
  const startedPolling = useRef(false);

  const poll = useCallback(() => {
    if (startedPolling.current) return;
    startedPolling.current = true;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - startedAt > SUMMARY_POLL_MAX_MS) {
        clearInterval(timer);
        setTimedOut(true);
        return;
      }
      onReload();
    }, SUMMARY_POLL_INTERVAL_MS);
  }, [onReload]);

  useEffect(() => {
    if (run.ai_summary === null && !timedOut) poll();
  }, [run.ai_summary, poll, timedOut]);

  return (
    <section className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">{t("summary.title")}</h2>
      {run.ai_summary ? (
        <p className="whitespace-pre-wrap text-sm text-zinc-800 dark:text-zinc-200">{run.ai_summary}</p>
      ) : timedOut ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">{t("summary.none")}</p>
      ) : (
        <LoadingState label={t("summary.waiting")} />
      )}
    </section>
  );
}

function ScreenshotButton({ runId, index }: { runId: string; index: number }) {
  const t = useTranslations("runs");
  const [loading, setLoading] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  async function open() {
    setLoading(true);
    setError(false);
    try {
      const { url: signedUrl } = await api.get<{ url: string }>(`/runs/${runId}/steps/${index}/screenshot`);
      setUrl(signedUrl);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void open()}
        disabled={loading}
        className="shrink-0 rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-950/40"
      >
        {loading ? t("screenshot.loading") : t("screenshot.show")}
      </button>
      {error && <span className="text-xs text-red-600 dark:text-red-400">{t("screenshot.error")}</span>}
      {url && (
        <div
          role="dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
          onClick={() => setUrl(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={t("screenshot.alt", { index: index + 1 })} className="max-h-full max-w-full rounded-md" />
          <button
            type="button"
            onClick={() => setUrl(null)}
            className="absolute right-4 top-4 rounded-md bg-white/10 px-3 py-1.5 text-sm text-white hover:bg-white/20"
          >
            {t("screenshot.close")}
          </button>
        </div>
      )}
    </>
  );
}
