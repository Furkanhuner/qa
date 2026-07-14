/**
 * Best-effort slug suggestion from a human-entered title, used to
 * auto-populate the test `key` field in the creation wizard. The result is
 * only a suggestion - it still must pass SLUG_PATTERN from @qratix/shared
 * before submit, and the user can freely overwrite it.
 *
 * Handles Turkish letters explicitly (a locale-aware NFKD strip is
 * unreliable for dotless-i/dotted-I) before falling back to a generic
 * non-alphanumeric collapse.
 */
const TURKISH_CHAR_MAP: Record<string, string> = {
  ç: "c",
  Ç: "c",
  ğ: "g",
  Ğ: "g",
  ı: "i",
  I: "i",
  İ: "i",
  ö: "o",
  Ö: "o",
  ş: "s",
  Ş: "s",
  ü: "u",
  Ü: "u",
};

export function slugify(input: string): string {
  const normalized = Array.from(input)
    .map((char) => TURKISH_CHAR_MAP[char] ?? char)
    .join("");

  return normalized
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}
