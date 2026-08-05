# `input_type`: reply kinds and human collaboration

`input_type` is the core field in Themis’s outbound reply contract. It tells integrators **how to display the message, whether AI may send directly, and whether a suggestion is attached**.

[简体中文](./zh-CN/concepts/input-type.md)

## Enum

| Value | Meaning | `reply` | `matched_type` |
|-------|---------|---------|----------------|
| **0** | Auto-reply | Final user-facing text | Template family `type` (pure template evidence) |
| **1** | Escalate to human | `null` (empty string on v0 compat API) | `null` |
| **2** | Escalate + AI suggestion | KB-evidence-backed generated reply (for human reference) | Related template family or KB context |

### `input_type=0` (auto-send)

- Evidence from **template library** (`search_templates` hit)
- Content passes hard gate and guard
- Integrator may show reply directly to the user

### `input_type=1` (escalate)

Typical triggers:

- intercept block or proactive escalation
- off-topic question, gate retries exhausted
- agent calls `escalate_to_human`
- pipeline error fallback (prefer escalate over raw error to user)

### `input_type=2` (suggest then escalate)

- Evidence from **knowledge base** (`search_kb`)
- AI-generated or rewritten content as human reference — **not** an approved auto-send template
- Human may edit and feed back as template examples (follow ingestion governance)

## Integrator collaboration

Common conventions:

- Burst user messages: **merge for 8 seconds** before calling AI (`conversation.merge_window_seconds`, default 8)
- After human clicks reply: AI **steps back immediately** — no dual-send with human
- `input_type=2`: show AI suggestion in back office; human edit may enter template library

Session-layer behavior is implemented in channel / FSM; evals calling `runReply` directly do not include the merge window.

## API fields

Themis formal response `data` example:

```json
{
  "input_type": 0,
  "trace_id": "...",
  "reply": "reply text",
  "matched_type": "cancel_subscription"
}
```

v0.0 compat maps `reply` → `response`, `trace_id` → `input_id`. See [api/reply.md](../api/reply.md).

## Related docs

- [architecture.md](./architecture.md) — which paths produce each `input_type`
- [evidence-and-gate.md](./evidence-and-gate.md) — evidence types and gate relationship
- [api/reply.md](../api/reply.md) — outbound response fields
