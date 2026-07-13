import { describe, expect, it } from "vitest";
import {
  SlugSchema,
  TestDependencySchema,
  TestRunStatusSchema,
  SuiteRunStatusSchema,
} from "./index";

describe("SlugSchema", () => {
  it("accepts a valid hyphenated lowercase slug", () => {
    expect(SlugSchema.parse("auth-login")).toBe("auth-login");
  });

  it("rejects a slug with spaces/capitals", () => {
    expect(() => SlugSchema.parse("Auth Login")).toThrow();
  });
});

describe("TestDependencySchema", () => {
  it("rejects a self-referencing dependency", () => {
    const id = "11111111-1111-1111-1111-111111111111";
    expect(() =>
      TestDependencySchema.parse({ test_id: id, depends_on_test_id: id }),
    ).toThrow();
  });

  it("accepts a dependency between two different tests", () => {
    const a = "11111111-1111-1111-1111-111111111111";
    const b = "22222222-2222-2222-2222-222222222222";
    expect(
      TestDependencySchema.parse({ test_id: a, depends_on_test_id: b }),
    ).toEqual({ test_id: a, depends_on_test_id: b });
  });
});

describe("enum completeness", () => {
  it("TestRunStatusSchema covers every documented run status", () => {
    expect(TestRunStatusSchema.options).toEqual([
      "queued",
      "running",
      "passed",
      "passed_retried",
      "failed",
      "skipped_dependency",
      "skipped_manual",
    ]);
  });

  it("SuiteRunStatusSchema covers every documented suite-run status", () => {
    expect(SuiteRunStatusSchema.options).toEqual([
      "running",
      "passed",
      "failed",
      "partial",
    ]);
  });
});
