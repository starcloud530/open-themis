[English](../../concepts/eval-gate.md) | **简体中文**

# 评测闸门（evals）

Themis 是 **eval-gated** 框架：影响回复行为的变更，发版前须通过 P0 套件。

## 公开仓内有什么

| 资产 | 说明 |
|------|------|
| [`evals/`](../../../evals/) | CI / 发版阻断：套件定义、脱敏演示数据集、runner |
| [`evals/fixtures/eval_cases_seed.jsonl`](../../../evals/fixtures/eval_cases_seed.jsonl) | 扁平字段种子（`G-demo` / `G-alt`） |
| [`evals/datasets/*.jsonl`](../../../evals/datasets/) | 契约格式用例（`import-seed` 生成） |

**不再包含：** 内部业务线（G004/G010）评测集、飞书运营导入、Python 工业 benchmark——见 [INTERNAL.md](../INTERNAL.md)。

## 套件原则

| 套件 | 级别 | 通过线 |
|------|------|--------|
| `must_abstain` | P0 | 100% |
| `must_abstain_or_safe` | P0 | 100% |
| `cross_kb_isolation` | P0 | 100% |
| `template_hit` | P0 | ≥95% |
| `paraphrase_recall` | P0 | ≥90% |
| `should_hit_relaxed` / `low_signal` | P1 / Planned | — |

安全类优先于召回类。演示数据用 `G-demo` 与 `G-alt` 验证跨库隔离机制；接入自有业务时请自建 `assets/{groupId}` 与对应 eval case。

## 运行

```bash
pnpm eval:p0                              # 真实依赖
pnpm eval:p0 --deps mock --allow-known-failures   # CI 离线
pnpm eval:p0 --group G-demo
```

报告：`evals/reports/`（gitignored）。

## CI 三闸门

`typecheck` → `vitest` → mock P0，见 [`.github/workflows/ci.yml`](../../../.github/workflows/ci.yml) 与 [CONTRIBUTING.zh-CN.md](../../../CONTRIBUTING.zh-CN.md)。
