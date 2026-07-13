import { describe, expect, it } from "vitest";
import { PlanSchema, UiStepSchema } from "./index";

describe("PlanSchema (UI)", () => {
  const examplePlan = {
    type: "ui",
    target: "{{env.base_url}}/login",
    steps: [
      { action: "navigate", url: "{{env.base_url}}/login" },
      {
        action: "fill",
        selector: "#user-name",
        value: "invalid_user",
        description: "Enter an invalid username",
      },
      { action: "fill", selector: "#password", value: "invalid_password" },
      { action: "click", selector: "#login-button" },
      { action: "assertVisible", selector: "[data-test='error']" },
    ],
  };

  it("accepts the exact example plan from spec Section 5", () => {
    const result = PlanSchema.parse(examplePlan);
    expect(result.type).toBe("ui");
    if (result.type === "ui") {
      expect(result.steps).toHaveLength(5);
    }
  });

  it("rejects a plan with an invented metadata field (title)", () => {
    const withTitle = { ...examplePlan, title: "Invalid login test" };
    expect(() => PlanSchema.parse(withTitle)).toThrow();
  });

  it("rejects a plan with invented per-step metadata (tags/retries)", () => {
    const withStepMetadata = {
      ...examplePlan,
      steps: [
        { action: "navigate", url: "https://example.com", retries: 2 },
      ],
    };
    expect(() => PlanSchema.parse(withStepMetadata)).toThrow();
  });

  it("rejects a bad action name", () => {
    expect(() =>
      UiStepSchema.parse({ action: "teleport", selector: "#x" }),
    ).toThrow();
  });

  it("rejects a plan with zero steps", () => {
    expect(() =>
      PlanSchema.parse({ type: "ui", target: "https://x", steps: [] }),
    ).toThrow();
  });

  it("applies the default waitFor timeout when omitted", () => {
    const step = UiStepSchema.parse({ action: "waitFor", selector: "#x" });
    if (step.action === "waitFor") {
      expect(step.timeoutMs).toBe(5000);
    }
  });
});
