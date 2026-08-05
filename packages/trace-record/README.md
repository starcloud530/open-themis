# trace-record — 请求轨迹追踪

自研轻量轨迹追踪：记录一次请求经过的**每个节点的输入输出 + 耗时 + token 消耗**，供评测回放与线上排查。对标 Langfuse / LangSmith 的核心能力（trace/span 记录），不做它们的分析 UI、prompt 版本管理和 ClickHouse 规模化存储。

定位是**库**而非独立服务：以 `@themis/trace-record` 被 runtime 引用，数据落自有存储（Mongo 或内存）。`sink/langfuse.ts` 预留可选双写，用于对拍验证。

## 数据模型

```
trace   一次用户请求：trace_id、group_id、输入、最终输出、总耗时、总 tokens、是否 Abstain
span    trace 下的一步：span_id、parent、kind、input、output、start/end、tokens、error
```

`span.kind` 与主路径对齐（见 `@themis/contracts`）：`intercept | translate | agent_run | tool | gate_retry | guard | …`（旧 workflow 枚举如 `router | recall | gate | generate` 仍保留于 trace 兼容层）。

- `tool` span 记录 Agent 工具调用（检索命中、转人工等）
- token 数直接取 provider 响应的 `usage` 字段，不自行估算

## 目录结构

```
src/
├── collector/     # Tracer API：埋点入口，内存攒批、异步落库
├── sink/          # memory（默认测试）、mongo（生产）、langfuse（可选双写）
└── query/         # 按 trace_id 回放节点树；按 group/时间聚合 token 成本
```

## 对外接口

由 `@themis/contracts` 的 `Tracer` / `TraceHandle` / `SpanHandle` 定义；`createTracer({ sink })` 为工厂入口。

主埋点位于 `packages/core/src/flow.ts` 的 `runReply`（外层 intercept / translate / Agent 步骤）及 Agent 内层工具循环。

## 不变量

1. **异步、不阻塞主链路**：攒批落库，trace 存储故障只丢埋点、绝不影响回复
2. 每条 trace/span 必带 `group_id`——租户隔离是 P0
3. token 数只取 provider `usage` 原值，禁止本地估算后混入同一字段
4. 每次 `runReply` 产出的完整节点轨迹必须能凭 `trace_id` 回放（评测闸门依赖）
