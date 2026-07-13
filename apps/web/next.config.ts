import path from "node:path";
import type { NextConfig } from "next";

/**
 * next-intl needs the `next-intl/config` module aliased to our
 * `i18n/request.ts` so `next-intl/server` can dynamically load the request
 * config. We wire this up by hand rather than via `next-intl/plugin`:
 * next-intl@3.26.x's plugin still writes to `experimental.turbo.resolveAlias`,
 * a key Next 16 renamed to the top-level `turbopack.resolveAlias` — under
 * that mismatch the alias is silently dropped and `next build`
 * (Turbopack by default in Next 16) fails with "Could not find next-intl
 * config file". Setting both the Turbopack and webpack aliases directly
 * avoids depending on the plugin catching up.
 */
const nextConfig: NextConfig = {
  transpilePackages: ["@qratix/shared"],
  turbopack: {
    resolveAlias: {
      "next-intl/config": "./i18n/request.ts",
    },
  },
  webpack(config) {
    config.resolve.alias["next-intl/config"] = path.resolve(__dirname, "i18n/request.ts");
    return config;
  },
};

export default nextConfig;
