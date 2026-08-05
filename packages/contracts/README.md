# @themis/contracts — 跨包契约

全仓共享的类型、Zod schema 与接口定义。改回复行为前应先动这里，再改 `core` / `agent` / `apps`。

## 主要内容

- **domain**：`ReplyRequest` / `ReplyResponse`、`input_type`、话术族、RAG 命中、trace span 枚举等
- **interfaces**：`ThemisDeps`（runner 与被测系统唯一依赖面）、`Tracer`、`Rag`、`Guard`、`TemplateStore` 等
- **config**：全局与 `assets/{groupId}/config.yaml` 合并后的组配置 schema
- **events**：NDJSON 流式事件（评测回放与调试）

## 使用约定

1. 新增对外字段须带 Zod schema，避免运行时与类型漂移
2. `ThemisDeps` 是 evals runner 与 `runReply` 的组装边界——实现可换，契约不变
3. 旧 workflow 相关类型（如 Answerability Gate 决策）仍保留于 domain，**仅 trace 兼容**；新功能勿再依赖

入口：`import { … } from "@themis/contracts"`。
