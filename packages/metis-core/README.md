# @themis/metis-core — 通用 Agent 运行时

与业务无关的 **LLM 工具循环**内核：`runAgentLoop`、模型客户端、会话事件落盘、上下文 token 估算。

## 导出（摘要）

- `createAgent` / `runAgentLoop` — 多轮 tool call 直到模型给出终态或预算耗尽
- `createModelClient` — 对接 OpenAI 兼容 API；`createScriptedModelClient` 供单测
- `tool` / `toolJsonSchema` — 工具定义辅助
- `session` — 事件日志读写（metis 会话目录约定）

## 与 Themis 的关系

`@themis/agent` 在此之上挂载客服工具与硬 gate；协议事件类型在 `@themis/metis-protocol`。二期 metis 桌面 Agent 可复用本包，与 `fsm/core` 同理分层。
