# Evidence and hard gate

Themis’s “don’t know, don’t reply” is not a prompt slogan — it is a **verifiable evidence chain**: the agent must submit via `submit_reply` with evidence traceable to this turn’s tool results; the deterministic gate rejects and retries on failure.

[简体中文](./zh-CN/concepts/evidence-and-gate.md)

## What counts as evidence

| Evidence type | Source tool | Typical `input_type` |
|---------------|-------------|----------------------|
| Template family | `search_templates` family / type | 0 |
| KB chunk | `search_kb` chunk id | 2 (generated suggestion) |

Rules:

- Evidence must come from **this conversation turn’s** real tool returns
- Forged citations are rejected at the tool layer (cannot cite families or chunks not retrieved)
- `submit_reply` without valid evidence → gate failure

## Hard gate checks

Inside the CS agent node, before output leaves:

1. **Submit shape** — terminal state must be `submit_reply`, not side effects of other tools
2. **Evidence binding** — evidence id / family matches this turn’s tool results
3. **Output guard** — `guard` config: forbidden commitments, blacklist, …

Any failure → inject warning to agent → rerun tool loop; **retries exhausted** → `escalate`, outer `runReply` returns `input_type=1`.

Group-level params (retry count, tool pack) in `assets/{groupId}/config.yaml`.

## Division of labor: intercept / guard

| Layer | Timing | Role |
|-------|--------|------|
| intercept | Before agent | Allow/deny lists, obvious escalation |
| Agent + hard gate | Retrieve and submit | Evidence chain, submit shape, retries |
| guard | Inside gate | Content safety, forbidden commitments |

## How evals verify

- `template_hit` / `paraphrase_recall` — assert `expect_reply_family` and evidence family
- `must_abstain*` — off-topic must not auto-send with `input_type=0`
- `cross_kb_isolation` — evidence must not cross business lines

Runner reads agent-submitted evidence, not only gold text (agent may rewrite approved templates). See [guides/evals.md](../guides/evals.md).

## Legacy note

Old workflow Answerability Gate decision types remain in contracts (trace compat) — **current main path does not use** a standalone answerability workflow; new features and docs use agent + hard gate. See [architecture.md](./architecture.md).

## Related docs

- [input-type.md](./input-type.md)
- [guides/writing-evals.md](../guides/writing-evals.md)
- [eval-gate.md](./eval-gate.md)
