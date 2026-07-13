import Link from "next/link";
import { getTranslations } from "next-intl/server";

/**
 * Dashboard skeleton (Slice 3). Real stats land in Slice 9 — for now this is
 * a welcome card + placeholder tiles so the shell has a home page.
 */
export default async function DashboardPage() {
  const t = await getTranslations("dashboard");

  const stats = [
    { key: "projects", value: "—" },
    { key: "environments", value: "—" },
    { key: "testRuns", value: "—" },
  ] as const;

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{t("subtitle")}</p>
      </div>

      <section className="rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">{t("welcomeTitle")}</h2>
        <p className="mt-2 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">{t("welcomeBody")}</p>
        <Link
          href="/projects"
          className="mt-4 inline-flex items-center rounded-md bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          {t("cta.viewProjects")}
        </Link>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <div
            key={stat.key}
            className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              {t(`stats.${stat.key}`)}
            </p>
            <p className="mt-2 text-2xl font-semibold text-zinc-900 dark:text-zinc-50">{stat.value}</p>
            <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">{t("stats.comingSoon")}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
