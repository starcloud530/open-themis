# Reply API (`POST /api/v1/reply`)

Themis outbound reply contract summary. Full integration drafts live in internal archive `workspace/backend2front/` (moved out of public tree).

[简体中文](./zh-CN/api/reply.md)

## Unified response envelope

Sync public APIs always return HTTP **200**; success is `code === 0`:

```json
{
  "code": 0,
  "msg": "success",
  "data": { }
}
```

| `code` | Meaning |
|--------|---------|
| `0` | Success; `data` is payload |
| `-1` | Failure; `msg` explains; `data` is `{}` |

Clients must check `code === 0`, not HTTP status alone.

## `POST /api/v1/reply` (recommended)

Themis canonical path, default port `:8080`.

### Request

```json
{
  "group_id": "G-demo",
  "conversation_id": "conv_xxx",
  "message": "How to change to another language?",
  "user_id": "optional",
  "language_code": "zh-CN",
  "ts": 1234567890
}
```

| Field | Required | Description |
|-------|----------|-------------|
| `group_id` | ✅ | Business line id; demo is `G-demo` |
| `conversation_id` | ✅ | Conversation id |
| `message` | ✅ | User text |
| `language_code` | ❌ | Desired reply language; agent organizes reply accordingly |
| `user_id` | ❌ | User identifier |
| `ts` | ❌ | Client timestamp |

### Success `data`

```json
{
  "input_type": 0,
  "trace_id": "a1b2c3d4-...",
  "reply": "reply text; null when input_type=1",
  "matched_type": "language_setting"
}
```

`input_type` semantics: [concepts/input-type.md](../concepts/input-type.md).

### Error example

```json
{
  "code": -1,
  "msg": "invalid_request",
  "data": {}
}
```

## Other paths

| Path | Use | Response `data` fields |
|------|-----|------------------------|
| `POST /api/v1/reply` | New integrations | `input_type`, `trace_id`, `reply`, `matched_type` |
| `POST /api/v1/customer_service/responses` | v0.0 compat | `input_id`, `input_type`, `response` |
| `POST /v1/reply` | Playground / legacy | Same as `/api/v1/reply` (envelope) |
| `POST /v1/reply/stream` | Playground SSE | SSE stream; final `result` is flat `ReplyResponse` |

### v0.0 compat request example

```json
{
  "input": [{ "type": "text", "text": "How to change to another language?" }],
  "language_code": "zh",
  "group_id": "G-demo",
  "user_id": "demo-user-1",
  "pkg": "com.example.app"
}
```

### v0.0 field mapping

| v0.0 | Themis |
|------|--------|
| `data.input_id` | `trace_id` |
| `data.input_type` | `input_type` |
| `data.response` | `reply` (`null` → `""`) |

v0 has no `conversation_id`; `user_id` doubles as session key.

## Integration checklist

- [ ] `language_code=zh` returns Chinese reply
- [ ] Different `group_id` data isolated (demo: `G-demo` / `G-alt`)
- [ ] `input_type=1`: v0 `response` is empty string; Themis `reply` is `null`
- [ ] Playground / ops console clients parse envelope: `envelope.code === 0` before reading `envelope.data`

## Related docs

- [concepts/architecture.md](../concepts/architecture.md) — pipeline behavior
- [guides/self-hosting.md](../guides/self-hosting.md) — deploy and ports
