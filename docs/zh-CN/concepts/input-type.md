[English](../../concepts/input-type.md) | **简体中文**

# input_type：回复类型与人工协同

`input_type` 是 Themis 对外回复契约的核心字段，告诉接入方：**这条消息应如何展示、是否由 AI 直发、是否附带建议**。

## 枚举

| 值 | 含义 | `reply` | `matched_type` |
|----|------|---------|----------------|
| **0** | 自动回复 | 最终发给用户的文本 | 话术族 `type`（纯话术证据） |
| **1** | 转人工 | `null`（v0 兼容接口为空字符串） | `null` |
| **2** | 转人工 + AI 建议 | KB 证据支撑的生成回复（供人工参考） | 相关话术族或 KB 上下文 |

### `input_type=0`（自动发出）

- 证据来自**话术库**（`search_templates` 命中）
- 内容须通过硬 gate 与 guard
- 接入方可将回复直接展示给用户

### `input_type=1`（转人工）

典型触发：

- intercept 拦截或主动转人工
- 无关问题、gate 重试用尽
- Agent 调用 `escalate_to_human`
- 管线异常兜底（宁可转人工，不裸抛错误）

### `input_type=2`（建议后转人工）

- 证据来自**知识库**（`search_kb`）
- AI 生成或改写的内容作为人工参考，**不**等同于可自动发出的核准话术
- 人工可编辑后回流为话术示例（需遵循入库治理）

## 与接入方的协作

常见约定：

- 用户连发消息：**8 秒合并**后再调 AI（`conversation.merge_window_seconds`，默认 8）
- 人工点击回复后：AI **立即让位**，不与人工双发
- `input_type=2`：后台展示 AI 建议，人工编辑后可入库

会话层行为由 channel / FSM 实现，evals 直接调用 `runReply` 时不包含合并窗口。

## API 字段

Themis 正式响应 `data` 示例：

```json
{
  "input_type": 0,
  "trace_id": "...",
  "reply": "回复文本",
  "matched_type": "cancel_subscription"
}
```

v0.0 兼容路径将 `reply` 映射为 `response`、`trace_id` 映射为 `input_id`。见 [api/reply.md](../api/reply.md)。

## 相关文档

- [architecture.md](./architecture.md) — 何种路径产生各 `input_type`
- [evidence-and-gate.md](./evidence-and-gate.md) — 证据类型与 gate 关系
- [api/reply.md](../api/reply.md) — 对外响应字段
