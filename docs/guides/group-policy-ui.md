# How to change business rules (Settings)

Ops-facing guide for editing **per-group** pipeline policy in the web console. No API keys or LLM endpoints are edited here.

[简体中文](../zh-CN/guides/group-policy-ui.md)

## What this page controls

Open **Settings → Group policy** (hash `#policy`). Stages appear in **fixed order** (no drag-reorder):

1. Conversation & human takeover  
2. Intercept  
3. Translate  
4. Support agent  
5. Knowledge recall (RAG)  
6. Output guard  
7. Escalate to human  

Each stage has an enable/disable control (or “Always on”) and expandable parameters. Disabling a stage skips it in the outer pipeline. Saving calls `PUT /v1/group/config` and writes `assets/{groupId}/config.yaml` with **in-process hot reload** — the next Playground reply uses the new policy without restarting the server.

## What stays out of Settings

| Concern | Where |
|---------|--------|
| LLM / embedding provider, model, **API keys** | `config.local.yaml` or env (`THEMIS_LLM_*`, …) |
| Canned-reply / KB **content** | Templates / KB pages |
| Pipeline **order** | Hard-coded in the runtime — only toggles and parameters here |

## Quick checklist

1. Pick the business line in the group switcher.  
2. Settings → Group policy.  
3. Toggle Intercept / Translate / Guard (and RAG / Escalate via tool packs).  
4. Adjust agent tools, `max_iterations`, RAG `top_k` / score threshold, conversation merge window as needed.  
5. **Save group policy**, then send a message in Playground to confirm.  
6. Use **Reload** if you edited the YAML on disk and want the form to refresh.

## Related

- Field reference: [config.md](./config.md)  
- Console overview: [apps/web/README.md](../../apps/web/README.md)  
- Issues [#43](https://github.com/starcloud530/open-themis/issues/43), [#40](https://github.com/starcloud530/open-themis/issues/40)
