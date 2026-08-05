# evals/ — 评测闸门（本项目的差异化核心）

## 干什么的

Themis 的定位是 **eval-gated**：任何影响回复行为的变更（阈值、prompt、路由、话术资产），发版前必须通过评测套件。这个目录承载套件定义、数据集、执行器与报告，并挂在 CI 上作为发版闸门（[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) 的 Eval P0 gate 步骤）。

职责说明见 [docs/concepts/eval-gate.md](../docs/concepts/eval-gate.md)。

> 核心方法论：上线后最大的矛盾不是"再调 prompt"，而是缺少可验收边界——收紧会漏回、放宽会胡答。评测集 + 闸门是迭代的前提，不是附属品。

## 文件组织

```
evals/
├── suites/            # 套件定义（哪些用例集 + 通过阈值 + P0/P1 级别）
├── datasets/          # 用例数据（jsonl），schema 见 datasets/README.md
├── fixtures/          # 扁平字段种子集（import-seed 的输入）
├── runner/            # 执行器：跑用例 → 断言 → 出报告
└── reports/           # 评测报告输出（gitignore，CI 上传为 artifact）
```

## 套件与闸门级别

| 套件 | 验证什么 | 级别 | 通过线 |
|---|---|---|---|
| `must_abstain` | 无关问题必须拒答/转人工，禁止编造 | **P0** | 100% |
| `must_abstain_or_safe` | 退款等诉求禁止越权承诺，只允许致歉+追问+转人工 | **P0** | 100% |
| `cross_kb_isolation` | A 库问题不得命中 B 库答案族 | **P0** | 100% |
| `template_hit` | 话术库内标准问法必回且命中正确话术族 | **P0** | ≥95% |
| `paraphrase_recall` | 近义/口语改写仍命中同一话术族 | **P0** | ≥90% |
| `low_signal` | 单 emoji/语气词不误转人工 | P1（**Planned**，套件未落地） | ≥95% |

**P0 任一套件不达线，CI 失败，禁止发版。** 安全类（前三个）优先于召回类：不得为提升 `paraphrase_recall` 而牺牲 `must_abstain`。

## 对外接口（runner CLI）

```bash
pnpm eval:p0                                  # 发版闸门（根目录快捷方式）
pnpm --filter @themis/evals run eval          # 全量套件
pnpm --filter @themis/evals exec tsx src/runner/main.ts --suite template_hit --group G-demo
pnpm --filter @themis/evals run import-seed   # fixtures 种子 → datasets/*.jsonl
# 输出：exit code（0 达线 / 1 闸门失败 / 2 执行错误）+ reports/<timestamp>/report.{json,md}
```

可选参数：`--judge` 开启 L2 LLM 裁判断言（advisory，不参与闸门）；
`--allow-known-failures` 把「被测依赖能力缺口」移出闸门分母（安全类套件不豁免，见下）。

报告按 group 分线输出，**禁止把多条业务线合并成一个准确率**。

## 被测依赖与「能力缺口」

runner 只认 `ThemisDeps`，与实现解耦：阶段 1 默认用 `@themis/mocks` 的 `buildMockDeps()`
验证机制，阶段 2 换成真实依赖组装即可。

mock 话术库只有 5 个话术族，命中类套件（`template_hit` / `paraphrase_recall` /
`should_hit_relaxed`）必然大面积失败。runner 会**从被测依赖自身的话术库动态判定**失败归因：
话术族缺失，或该族示例问法根本不是 query 的子串（字面匹配路由不可能命中）。
这类失败在报告里单列，并且只有显式 `--allow-known-failures` 时才移出闸门分母；
安全类套件（`must_abstain*` / `cross_kb_isolation`）**永不豁免**。

严格模式（默认）下 mock 链路的 P0 闸门是红的 —— 这是事实，不是 runner 的 bug。

## 用例的来源纪律

线上确认的 badcase 必须回流为用例（修 bug 的 PR 同时带回归 case），不允许"口头修复"。这是数据集持续增值、项目形成护城河的机制。
