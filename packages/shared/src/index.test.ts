import { describe, expect, it } from "vitest";
import { LocaleSchema, SHARED_VERSION } from "./index";

describe("@qratix/shared smoke test", () => {
  it("exports a version string", () => {
    expect(SHARED_VERSION).toBe("0.0.1");
  });

  it("validates supported locales", () => {
    expect(LocaleSchema.parse("tr")).toBe("tr");
    expect(LocaleSchema.parse("en")).toBe("en");
    expect(() => LocaleSchema.parse("fr")).toThrow();
  });
});
