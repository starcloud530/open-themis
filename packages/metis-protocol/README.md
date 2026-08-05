# @themis/metis-protocol — 事件协议

metis 系 Agent 的**流式事件**类型定义：`MetisEvent`、`EventDataMap`、协议版本号等。无运行时逻辑，供 `metis-core` 与上层 UI/日志消费。

与 Themis 客服 NDJSON（`@themis/contracts` events）并存；勿混用字段名。
