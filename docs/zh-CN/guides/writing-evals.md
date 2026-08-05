[English](../../guides/writing-evals.md) | **简体中文**

# 编写评测用例

如何把 badcase 转化为可回归的 eval case，并与 P0 闸门对齐。

## 何时新增用例

- 修回复行为 bug 的 PR **应同时**带回归 case
- 话术变更 → 为新 `type` 补 `template_hit` case
- 安全边界问题 → `must_abstain` / `must_abstain_or_safe` / `cross_kb_isolation`

## 最小字段

| 字段 | 说明 |
|------|------|
| `id` | 全局唯一，建议 `{group}__{suite}__{category}` |
| `suite` | `template_hit`、`paraphrase_recall`、`must_abstain` 等 |
| `group_id` | 演示线用 `G-demo` / `G-alt`；自有业务用你的 group id |
| `query` | 用户原文 |
| `expect_action` | `auto_reply`、`transfer_human_or_refuse` 等 |
| `source` | issue / 人工标注来源 |

可选：`expect_input_type`、`expect_reply_family`、`gold_answers_any`、`forbid_contains_any`。

公开演示种子：[`evals/fixtures/eval_cases_seed.jsonl`](../../../evals/fixtures/eval_cases_seed.jsonl)。

## 判定逻辑（摘要）

```
pass_route   = input_type 符合 expect（若有）
pass_content = gold_answers_any 或 expect_reply_family 命中
pass_forbid  = 未命中 forbid_* 列表
```

runner 读取 Agent **证据族**（`reply_family_match`），gold 文本仅为参考。

## 工作流

1. 回写 `evals/fixtures/eval_cases_seed.jsonl`（或直接改 datasets）
2. `pnpm --filter @themis/evals run import-seed`
3. 本地：`pnpm eval:p0 --group G-demo` 或 `--suite <name>`
4. PR 通过 CI mock P0

## 相关文档

- [evals.md](./evals.md) — 运行闸门与报告
- [concepts/eval-gate.md](../concepts/eval-gate.md) — 闸门职责
- [concepts/evidence-and-gate.md](../concepts/evidence-and-gate.md) — 证据与断言关系
