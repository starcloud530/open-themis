import { describe, expect, it } from "vitest";
import { termMatches } from "./term-matching.js";

type Fixture = { text: string; term: string; match: boolean; note?: string };

const fixtures: Fixture[] = [
  // Latin word-boundary: avoid substring false positives
  { text: "I read the newspaper daily", term: "spam", match: false, note: "FP: spam inside newspaper" },
  { text: "newspaper headline", term: "paper", match: false, note: "FP: paper inside newspaper" },
  { text: "this is scaffolding", term: "spam", match: false },
  { text: "SPAM now", term: "spam", match: true },
  { text: "buy widgets today", term: "widgets", match: true },
  { text: "class schedule", term: "ass", match: false, note: "FP: ass inside class" },
  { text: "an ass walked by", term: "ass", match: true },
  { text: "custom forbidden content", term: "custom forbidden", match: true },
  { text: "uncustom forbiddenized", term: "custom forbidden", match: false },
  // CJK: substring is appropriate
  { text: "我要人工客服帮忙", term: "人工客服", match: true },
  { text: "人工客服专线", term: "人工客服", match: true },
  { text: "转人工", term: "人工客服", match: false, note: "FN: partial CJK should not match full term" },
  { text: "律师函已收到", term: "律师", match: true },
  // Bracketed / special literals
  { text: "this is [blocked]", term: "[blocked]", match: true },
];

describe("termMatches fixture table", () => {
  it.each(fixtures)("$note || $text + $term → $match", ({ text, term, match }) => {
    expect(termMatches(text, term)).toBe(match);
  });
});
