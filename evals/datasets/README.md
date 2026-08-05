# evals/datasets

契约格式（`evalCaseSchema`）用例。由 `pnpm --filter @themis/evals run import-seed` 从
[`../fixtures/eval_cases_seed.jsonl`](../fixtures/eval_cases_seed.jsonl) 生成。

公开仓仅含脱敏演示线：`G-demo` / `G-alt`。内部业务评测集已迁出，见 [docs/INTERNAL.md](../../docs/INTERNAL.md)。

## 示例字段

```json
{
  "id": "G-demo__template__greeting",
  "suite": "template_hit",
  "group_id": "G-demo",
  "query": "Hello / Hi",
  "expect": {
    "input_type_in": [0],
    "reply_family": "greeting",
    "gold_answers_any": ["Hello, how can I help you?"]
  }
}
```

## 纪律

1. 修改或删除既有用例需在 PR 说明原因。
2. 真实线上数据入库前必须脱敏；**不要**把内部业务 jsonl 直接提交到公开远程。
3. 手工新增用例请同时回写 `fixtures/eval_cases_seed.jsonl`，避免下次 `import-seed` 覆盖。
