# @themis/memory — 会话历史

为 Agent 提供最近 N 条对话记忆（默认 20），供 `runReply` 在调用 CS Agent 前注入上下文。

- `createInMemoryMemory` — 单测与 mock 链路
- `createMongoMemory` — 生产持久化

接口定义见 `@themis/contracts` 的 `Memory`；组级条数上限由组配置控制。
