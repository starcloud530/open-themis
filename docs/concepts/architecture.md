# Architecture: outer flow + inner agent + hard gate

A single Themis reply path has two layers: an **outer deterministic control flow** orchestrating intercept / translate / memory / finish; and an **inner CS agent node** that retrieves and submits inside a tool loop, with a **hard gate** before output leaves the node.

Implementation entry: `runReply` in [`packages/core/src/flow.ts`](../../packages/core/src/flow.ts).

[简体中文](./zh-CN/concepts/architecture.md)

## Outer control flow

```
intercept → (group toggle) translate → memory history → CS agent node → finish
```

| Step | Role |
|------|------|
| **intercept** | LLM + allow/deny lists; on `block` or `to_human`, escalate immediately (`input_type=1`) |
| **translate** | Align user message to English query (template library language); group config can disable to save tokens |
| **memory** | Inject recent session history (default 20 messages) for the agent |
| **CS agent** | Inner tool loop + hard gate retries; detail spans attach to trace |
| **finish** | Return by `input_type`, or escalate when gate retries are exhausted |

Session layer (8s message merge, human takeover mutes AI) wraps `runReply` at the channel entry via `fsm` / `conversation` — not inside this function. The evals runner also drives `runReply` directly.

## Inner CS agent node

Agent uses the metis tool loop (`runAgentLoop`). Typical tools:

- `search_templates` — template library retrieval
- `search_kb` — KB RAG
- `escalate_to_human` — proactive escalation
- `submit_reply` — submit final reply (**evidence required**)

## Hard gate (main path)

Before output leaves the agent node, deterministic gate checks:

1. Submitted via `submit_reply` (not another tool posing as terminal state)
2. Evidence from **this turn’s** real tool returns (template family or KB chunk id)
3. Output guard pass (no forbidden commitments, blacklist, …)

On failure → inject warning to agent and rerun; **when retries exhausted → escalate** — no raw hallucination shipped.

> **Legacy:** Early workflow Answerability Gate remains in trace compatibility layers — **not** the current main path. New integrations and docs use intercept → agent + hard gate.

## Flow diagram

```mermaid
flowchart TD
    subgraph outer [Outer: deterministic control flow]
        CH[channel HTTP/SSE] --> IC[intercept]
        IC -->|block / to_human| HU[escalate input_type=1]
        IC -->|pass| TR[translate]
        TR --> AG
        GATE{"hard gate: submit + evidence + guard"}
        GATE -->|pass| OUT[reply input_type 0/2]
        GATE -->|fail, retries left| RETRY[inject warning, rerun agent]
        RETRY --> AG
        GATE -->|retries exhausted| HU
    end
    subgraph inner [Inner: metis agent node]
        AG["runAgentLoop"] --> T1[search_templates]
        AG --> T2[search_kb]
        AG --> T3[escalate_to_human]
        AG --> T4["submit_reply (evidence required)"]
        MEM[(memory: session history)] --> AG
    end
```

## Per-group configuration

`assets/{groupId}/config.yaml` deep-merges onto global `config.example.yaml`, controlling:

- Component toggles: `intercept`, `translate`, `guard`
- Agent params: tool pack, iteration budget, gate retry count

Demo: `examples/G-demo/config.yaml`.

## Related concepts

- [input-type.md](./input-type.md) — reply contract `input_type` 0/1/2
- [evidence-and-gate.md](./evidence-and-gate.md) — evidence and gate details
- [multi-kb-isolation.md](./multi-kb-isolation.md) — multi-line isolation
