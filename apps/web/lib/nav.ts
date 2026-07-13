/**
 * Data-driven nav: the header renders this list rather than hardcoding
 * links, so later slices (Tests, Suites, ...) just add an entry here.
 * `labelKey` is a key under the `common.nav` message namespace.
 */
export interface NavItem {
  href: string;
  labelKey: "dashboard" | "projects";
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", labelKey: "dashboard" },
  { href: "/projects", labelKey: "projects" },
];
