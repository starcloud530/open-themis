# Themis architecture (Helpdesk KB)

Outer layer is deterministic control flow; the inner customer-service node is a tool-calling agent.

## Outer flow

channel HTTP/SSE → intercept → (optional) translate → CS Agent → hard gate → reply or human handover.

## Inner agent tools

- `search_templates` — match approved QA families
- `search_kb` — retrieve knowledge chunks for this `group_id`
- `escalate_to_human` — safe exit when evidence is missing
- `submit_reply` — must include evidence from tools in this run

## Hard gate

Checks submit + evidence provenance + output guard. Failures retry with a warning; exhausted retries become `input_type=1`.

## Isolation

Each `group_id` has its own templates, KB, and config under `assets/{groupId}/`. Cross-group leakage is a P0 eval failure.
