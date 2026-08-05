import { describe, expect, it } from "vitest";
import { DEFAULT_MIN_LENGTH, passesMinLength, tokenize } from "./index.js";

describe("tokenize", () => {
  it("keeps Latin words whole and lowercases", () => {
    expect(tokenize("Refund Policy NOW")).toEqual(["refund", "policy", "now"]);
  });

  it("emits CJK unigrams and bigrams instead of one giant token", () => {
    const tokens = tokenize("怎么提款");
    expect(tokens).toContain("怎");
    expect(tokens).toContain("么");
    expect(tokens).toContain("提");
    expect(tokens).toContain("款");
    expect(tokens).toContain("怎么");
    expect(tokens).toContain("么提");
    expect(tokens).toContain("提款");
    expect(tokens).not.toContain("怎么提款");
  });

  it("splits Latin and CJK runs in mixed text", () => {
    const tokens = tokenize("VIP退款流程");
    expect(tokens).toContain("vip");
    expect(tokens).toContain("退");
    expect(tokens).toContain("款");
    expect(tokens).toContain("退款");
  });

  it("drops English stopwords when requested", () => {
    expect(tokenize("how to cancel subscription", { dropStopwords: true })).toEqual([
      "cancel",
      "subscription",
    ]);
  });
});

describe("passesMinLength", () => {
  it("requires Latin min length 3 by default", () => {
    expect(passesMinLength("ab", DEFAULT_MIN_LENGTH)).toBe(false);
    expect(passesMinLength("abc", DEFAULT_MIN_LENGTH)).toBe(true);
  });

  it("allows short CJK unigrams and bigrams", () => {
    expect(passesMinLength("退", DEFAULT_MIN_LENGTH)).toBe(true);
    expect(passesMinLength("退款", DEFAULT_MIN_LENGTH)).toBe(true);
  });

  it("rejects pure-digit tokens", () => {
    expect(passesMinLength("12345", DEFAULT_MIN_LENGTH)).toBe(false);
  });
});
