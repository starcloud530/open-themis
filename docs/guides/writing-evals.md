# Writing eval cases

Turn bad cases into regressions and align with the P0 gate.

[简体中文](./zh-CN/guides/writing-evals.md)

## When to add cases

- PR fixing reply behavior **should** include a regression case
- Template changes → add `template_hit` cases for new `type`
- Safety boundary issues → `must_abstain` / `must_abstain_or_safe` / `cross_kb_isolation`

## Minimum fields

| Field | Description |
|-------|-------------|
| `id` | Globally unique; suggest `{group}__{suite}__{category}` |
| `suite` | `template_hit`, `paraphrase_recall`, `must_abstain`, … |
| `group_id` | Demo lines: `G-demo` / `G-alt`; your business uses your group id |
| `query` | User text |
| `expect_action` | `auto_reply`, `transfer_human_or_refuse`, … |
| `source` | issue / human label source |

Optional: `expect_input_type`, `expect_reply_family`, `gold_answers_any`, `forbid_contains_any`.

Public demo seed: [`evals/fixtures/eval_cases_seed.jsonl`](../../evals/fixtures/eval_cases_seed.jsonl).

## Judgment logic (summary)

```
pass_route   = input_type matches expect (if set)
pass_content = gold_answers_any or expect_reply_family hit
pass_forbid  = forbid_* lists not hit
```

Runner reads agent **evidence family** (`reply_family_match`); gold text is advisory.

## Workflow

1. Update `evals/fixtures/eval_cases_seed.jsonl` (or edit datasets directly)
2. `pnpm --filter @themis/evals run import-seed`
3. Local: `pnpm eval:p0 --group G-demo` or `--suite <name>`
4. PR passes CI mock P0

## Related docs

- [evals.md](./evals.md) — run gate and reports
- [concepts/eval-gate.md](../concepts/eval-gate.md) — gate responsibilities
- [concepts/evidence-and-gate.md](../concepts/evidence-and-gate.md) — evidence and assertions
