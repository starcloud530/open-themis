[English](../../api/reply.md) | **简体中文**

# 回复 API（`POST /api/v1/reply`）

Themis 对外回复契约摘要。完整对接草稿见内部 archive `workspace/backend2front/`（已迁出公开仓）。

## 统一响应信封

对外同步接口 HTTP 状态码恒为 **200**，成败看 `code`：

```json
{
  "code": 0,
  "msg": "success",
  "data": { }
}
```

| `code` | 含义 |
|--------|------|
| `0` | 成功，`data` 为业务体 |
| `-1` | 失败，`msg` 为错误说明，`data` 为 `{}` |

客户端应判断 `code === 0`，不要仅依赖 HTTP 状态码。

## `POST /api/v1/reply`（推荐）

Themis 正式路径，默认端口 `:8080`。

### 请求

```json
{
  "group_id": "G-demo",
  "conversation_id": "conv_xxx",
  "message": "How to change to another language?",
  "user_id": "可选",
  "language_code": "zh-CN",
  "ts": 1234567890
}
```

| 字段 | 必填 | 说明 |
|------|------|------|
| `group_id` | ✅ | 业务线 id，演示为 `G-demo` |
| `conversation_id` | ✅ | 会话 ID |
| `message` | ✅ | 用户文本 |
| `language_code` | ❌ | 期望回复语言；传入后 Agent 按此组织回复 |
| `user_id` | ❌ | 用户标识 |
| `ts` | ❌ | 客户端时间戳 |

### 成功响应 `data`

```json
{
  "input_type": 0,
  "trace_id": "a1b2c3d4-...",
  "reply": "回复文本；input_type=1 时为 null",
  "matched_type": "language_setting"
}
```

`input_type` 语义见 [concepts/input-type.md](../concepts/input-type.md)。

### 错误示例

```json
{
  "code": -1,
  "msg": "invalid_request",
  "data": {}
}
```

## 其它路径

| 路径 | 用途 | 响应 `data` 字段 |
|------|------|------------------|
| `POST /api/v1/reply` | 新接入推荐 | `input_type`, `trace_id`, `reply`, `matched_type` |
| `POST /api/v1/customer_service/responses` | v0.0 兼容 | `input_id`, `input_type`, `response` |
| `POST /v1/reply` | Playground / 旧调用 | 同 `/api/v1/reply`（信封格式） |
| `POST /v1/reply/stream` | Playground SSE | SSE 事件流；末尾 `result` 为扁平 `ReplyResponse` |

### v0.0 兼容请求示例

```json
{
  "input": [{ "type": "text", "text": "How to change to another language?" }],
  "language_code": "zh",
  "group_id": "G-demo",
  "user_id": "demo-user-1",
  "pkg": "com.example.app"
}
```

### v0.0 字段映射

| v0.0 | Themis |
|------|--------|
| `data.input_id` | `trace_id` |
| `data.input_type` | `input_type` |
| `data.response` | `reply`（`null` → `""`） |

v0 无 `conversation_id`；`user_id` 兼作会话键。

## 联调检查

- [ ] `language_code=zh` 返回中文回复
- [ ] 不同 `group_id` 数据隔离（演示可用 `G-demo` / `G-alt`）
- [ ] `input_type=1` 时 v0 `response` 为空字符串，Themis `reply` 为 `null`
- [ ] Playground / 运维控制台客户端解析信封：`envelope.code === 0` 后再读 `envelope.data`

## 相关文档

- [concepts/architecture.md](../concepts/architecture.md) — 管线行为
- [guides/self-hosting.md](../guides/self-hosting.md) — 部署与端口
