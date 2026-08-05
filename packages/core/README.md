# @themis/core — 外层回复控制流

单次用户消息的**确定性编排**入口：`runReply`（`src/flow.ts`）。

## 主路径

```
intercept →（组开关）translate → memory 历史 → CS Agent 节点（内层工具循环 + 硬 gate 重试）→ finish
```

- 组件启停由 `assets/{groupId}/config.yaml` deep-merge 到全局配置
- 会话层（8s 合并、人工接管）由 `fsm/conversation` 在 channel 入口包裹本函数，不在 `runReply` 内部
- evals runner 直接调用 `runReply`，与线上一致

## 依赖

通过 `ThemisDeps` 注入 intercept、translate、memory、agent、guard、tracer 等；`apps/runtime` 负责真实组装，`@themis/mocks` 供 CI 离线闸门。

架构说明：[docs/concepts/architecture.md](../../docs/concepts/architecture.md)。
