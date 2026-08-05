# evals/runner

## 干什么的

评测执行器：加载套件定义 → 逐条跑用例 → 断言 → 生成分线报告 → 以 exit code 表达闸门结果。

> 实现在 `../src/`（TS ESM，`tsx` 直跑）。本目录仅保留说明，历史 Go 版文件名已不适用。

## 文件组织

```
src/
├── runner/main.ts     # CLI 入口与参数解析
├── suite.ts           # 套件定义加载（yaml + zod）与选择器
├── dataset.ts         # jsonl 数据集加载（逐行 zod 校验，坏行带行号）
├── convert.ts         # 种子集（扁平字段）→ 契约 evalCaseSchema
├── executor.ts        # 逐条/多轮执行、分线统计、闸门结论
├── assertions.ts      # L1 规则断言（见 suites/README.md 的断言器表）
├── gap.ts             # 失败归因：被测依赖能力缺口探测
└── report.ts          # report.json（机器读）+ report.md（人读）+ stdout 汇总
```

## 对外接口

```bash
tsx src/runner/main.ts --suites p0|p1|all|<name>[,<name>...]
       --group G-demo                 # 可选：只跑某业务线
       --out <dir>                  # 报告目录（默认 evals/reports）
       --allow-known-failures       # 依赖能力缺口不计入闸门分母（安全类不豁免）
       --judge                      # 开启 L2 LLM 裁判（advisory）
# exit 0 = 全部达线；exit 1 = 有 P0 套件不达线；exit 2 = 执行错误
```

被测对象通过 `ThemisDeps` 注入（默认 `@themis/mocks` 的 `buildMockDeps()`），
runner 直接驱动 `@themis/core` 的 `runReply`，不依赖 HTTP 服务与外部中间件；
需要评测远端服务时只要提供一套走 HTTP 的 `ThemisDeps` 实现即可。

## 报告格式要点

- 按 `group_id` 分节，每节列：套件 → 通过/分母 → 通过率 → 通过线 → 能力缺口 → 结论。
- 顶部给出闸门结论：`GATE: PASS / FAIL (failed: cross_kb_isolation@G-alt)`。
- 失败明细含 query、期望、实际（`input_type` / `matched_type` / gate reason / reply）、逐条断言原因、notes、source。
- 证据与 gate 决策从 NDJSON 事件流旁路抓取（`ReplyResponse` 契约里没有这些字段），便于定位是召回问题还是闸门问题。
- `report.json` 供 CI 注释 PR 使用。
