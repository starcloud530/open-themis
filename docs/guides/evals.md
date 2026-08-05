# Running evals and the P0 gate

How to run evals in this repo, read reports, and align with CI.

[简体中文](./zh-CN/guides/evals.md)

## Common commands

```bash
# Release gate (root shortcut)
pnpm eval:p0

# Offline mock (same as CI, zero external deps)
pnpm eval:p0 --deps mock --allow-known-failures

# Single demo group
pnpm eval:p0 --group G-demo

# Invoke runner directly
pnpm --filter @themis/evals run eval
pnpm --filter @themis/evals exec tsx src/runner/main.ts --suite template_hit --group G-demo
```

Reports: `evals/reports/<timestamp>/report.{json,md}` (gitignored).

## P0 suites and pass lines

| Suite | Level | Pass line |
|-------|-------|-----------|
| `must_abstain` | P0 | 100% |
| `must_abstain_or_safe` | P0 | 100% |
| `cross_kb_isolation` | P0 | 100% |
| `template_hit` | P0 | ≥95% per line |
| `paraphrase_recall` | P0 | ≥90% per line |
| `low_signal` | P1 (**Planned**) | ≥95% |

Any P0 suite below line → exit code 1, CI fails.

## Mock and `--allow-known-failures`

Mock template library covers few families; hit-class suites may fail due to “capability gaps” (missing family or literal routing cannot hit). Runner attributes cause; **only** with explicit `--allow-known-failures` are those removed from gate denominator.

Safety suites (`must_abstain*`, `cross_kb_isolation`) are **never** waived.

## Reading reports

- Per `group_id` — do not merge accuracy across lines
- Failures include query, actual, expected, suite
- L2 LLM judge (`--judge`) is advisory — not part of gate

## Preview-quality unit goldens (complement P0)

Beyond `evals/` suites, CI unit tests lock sharp edges called out in preview reviews:

| Theme | Where |
|-------|--------|
| Latin LID (fr/es/de/pt not English passthrough) | `packages/ai/src/lid.test.ts` |
| Cross-group Keyword graph isolation | `packages/rag/src/recallers/graph.test.ts` |
| Guard rewrite language (en/zh) | `packages/guard/src/index.test.ts` |
| Template paraphrase + embed ranking | `packages/harness/src/template-search.test.ts` |
| CJK tokenize / keywords | `packages/text`, `packages/rag/src/keywords.test.ts` |
| auto_send quote↔reply coverage | `packages/harness/src/tools.test.ts` |

These are appropriate quality gates for the `0.1.0` technical preview; expand into `evals/` suites when baselines stabilize.

## Writing cases

See [writing-evals.md](./writing-evals.md). Gate responsibilities: [concepts/eval-gate.md](../concepts/eval-gate.md).

## Layout

```
evals/
├── suites/       # suite defs and thresholds
├── datasets/     # jsonl cases
├── runner/       # executor
└── reports/      # output (gitignore)
```

Full runner notes: [evals/README.md](../../evals/README.md).
