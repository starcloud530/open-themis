import { describe, expect, it } from "vitest";
import { tokenOverlapCoverage } from "./overlap.js";

describe("tokenOverlapCoverage", () => {
  it("rewards faithful paraphrase against a verbatim quote", () => {
    const reply = "Please open Settings and go to Subscriptions to cancel.";
    const quote = "Open Settings → Subscriptions (fixture).";
    expect(tokenOverlapCoverage(reply, quote)).toBeGreaterThanOrEqual(0.25);
  });

  it("stays low when reply diverges from an unrelated verbatim quote", () => {
    const reply = "We cannot refund this purchase.";
    const quote = "Open Settings → Subscriptions (fixture).";
    expect(tokenOverlapCoverage(reply, quote)).toBeLessThan(0.25);
  });
});
