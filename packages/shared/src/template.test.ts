import { describe, expect, it } from "vitest";
import { extractTemplateRefs, maskSecrets, resolveTemplates } from "./index";

describe("extractTemplateRefs", () => {
  it("parses env.* refs", () => {
    expect(extractTemplateRefs("{{env.base_url}}/login")).toEqual([
      { raw: "{{env.base_url}}", scope: "env", key: "base_url" },
    ]);
  });

  it("parses testKey.var refs (e.g. auth-login.token)", () => {
    expect(extractTemplateRefs("Cookie: token={{auth-login.token}}")).toEqual([
      { raw: "{{auth-login.token}}", scope: "auth-login", key: "token" },
    ]);
  });

  it("parses bare self-scope refs", () => {
    expect(extractTemplateRefs("{{token}}")).toEqual([
      { raw: "{{token}}", scope: "self", key: "token" },
    ]);
  });

  it("finds multiple refs in one string", () => {
    const refs = extractTemplateRefs(
      "{{env.base_url}}/booking?auth={{auth-login.token}}",
    );
    expect(refs).toHaveLength(2);
  });
});

describe("resolveTemplates", () => {
  it("resolves every ref via the resolver", () => {
    const resolved = resolveTemplates(
      "{{env.base_url}}/login?token={{auth-login.token}}&t={{token}}",
      (scope, key) => {
        if (scope === "env" && key === "base_url") return "https://example.com";
        if (scope === "auth-login" && key === "token") return "abc123";
        if (scope === "self" && key === "token") return "xyz789";
        return undefined;
      },
    );
    expect(resolved).toBe(
      "https://example.com/login?token=abc123&t=xyz789",
    );
  });

  it("leaves unresolved refs intact", () => {
    const resolved = resolveTemplates("{{env.missing}}", () => undefined);
    expect(resolved).toBe("{{env.missing}}");
  });

  it("round-trips: extract -> resolve produces no remaining refs when all resolve", () => {
    const text = "{{env.base_url}}/x/{{auth-login.token}}";
    const resolved = resolveTemplates(text, () => "value");
    expect(extractTemplateRefs(resolved)).toHaveLength(0);
  });
});

describe("maskSecrets", () => {
  it("replaces every occurrence of a secret value", () => {
    expect(maskSecrets("token=abc123&again=abc123", ["abc123"])).toBe(
      "token=***&again=***",
    );
  });

  it("ignores empty and short (<3 char) values", () => {
    expect(maskSecrets("ab a x", ["", "a", "ab"])).toBe("ab a x");
  });

  it("masks longer secrets before shorter ones that are substrings", () => {
    expect(maskSecrets("prefix-secret-full", ["secret-full", "full"])).toBe(
      "prefix-***",
    );
  });

  it("is a no-op with no secret values", () => {
    expect(maskSecrets("hello world", [])).toBe("hello world");
  });
});
