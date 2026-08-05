[English](../../guides/evals.md) | **简体中文**

# 运行评测与 P0 闸门

本指南说明如何在本仓库运行 evals、读懂报告，以及与 CI 对齐。

## 常用命令

```bash
# 发版闸门（根目录快捷方式）
pnpm eval:p0

# 离线 mock（CI 同款，零外部依赖）
pnpm eval:p0 --deps mock --allow-known-failures

# 单演示业务线
pnpm eval:p0 --group G-demo

# 直接调用 runner
pnpm --filter @themis/evals run eval
pnpm --filter @themis/evals exec tsx src/runner/main.ts --suite template_hit --group G-demo
```

报告输出到 `evals/reports/<timestamp>/report.{json,md}`（gitignored）。

## P0 套件与通过线

| 套件 | 级别 | 通过线 |
|------|------|--------|
| `must_abstain` | P0 | 100% |
| `must_abstain_or_safe` | P0 | 100% |
| `cross_kb_isolation` | P0 | 100% |
| `template_hit` | P0 | ≥95% / 线 |
| `paraphrase_recall` | P0 | ≥90% / 线 |
| `low_signal` | P1（**Planned**） | ≥95% |

任一套 P0 不达线 → exit code 1，CI 失败。

## mock 与 `--allow-known-failures`

mock 话术库仅覆盖少量话术族，命中类套件可能因「能力缺口」失败（族缺失或字面路由不可能命中）。runner 会标注归因；**仅**在显式传入 `--allow-known-failures` 时移出闸门分母。

安全类套件（`must_abstain*`、`cross_kb_isolation`）**永不豁免**。

## Preview 质量单元黄金用例（补充 P0）

除 `evals/` 套件外，CI 单测锁定 preview 评审指出的尖角：

| 主题 | 位置 |
|------|------|
| 拉丁 LID（fr/es/de/pt 不误当英文直通） | `packages/ai/src/lid.test.ts` |
| 跨组 Keyword 图隔离 | `packages/rag/src/recallers/graph.test.ts` |
| Guard 改写语言（en/zh） | `packages/guard/src/index.test.ts` |
| 话术 paraphrase + embed 排序 | `packages/harness/src/template-search.test.ts` |
| CJK 分词 / 关键词 | `packages/text`、`packages/rag/src/keywords.test.ts` |
| auto_send 引用↔回复覆盖 | `packages/harness/src/tools.test.ts` |

适合 `0.1.0` 技术预览的质量门；基线稳定后再扩进 `evals/` 套件。

## 报告阅读

- 按 `group_id` 分线，禁止合并准确率
- 失败项含 query、actual、expected、suite
- L2 LLM judge（`--judge`）为 advisory，不参与闸门

## 编写用例

见 [writing-evals.md](./writing-evals.md)。职责说明见 [concepts/eval-gate.md](../concepts/eval-gate.md)。

## 目录结构

```
evals/
├── suites/       # 套件定义与阈值
├── datasets/     # jsonl 用例
├── runner/       # 执行器
└── reports/      # 输出（gitignore）
```

更完整的 runner 说明见 [evals/README.md](../../../evals/README.md)。
