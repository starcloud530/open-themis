# @themis/web

Themis **developer playground / ops console (preview)** (Next.js App Router).

This is **not** a production admin panel or IAM console. Use it to dogfood replies, browse traces/sessions/evals, maintain KB fixtures, and (S1) tweak per-group policy. Policy of record is YAML under `config.local.yaml` + `assets/{groupId}/config.yaml`; the Settings editor persists group policy via `PUT /v1/group/config` ([#17](https://github.com/starcloud530/open-themis/issues/17)). Epic: [#14](https://github.com/starcloud530/open-themis/issues/14).

## Develop

```bash
# repo root
pnpm install
pnpm --filter @themis/web dev
```

Default: **Mock** mode → http://localhost:3100

## Env

| Variable | Meaning | Default |
|----------|---------|---------|
| `NEXT_PUBLIC_USE_MOCK` | `0` = real API; anything else = Mock | Mock on |
| `NEXT_PUBLIC_THEMIS_API` | Backend base (localhost) | `http://localhost:8080` |
| `NEXT_PUBLIC_THEMIS_WEB_TOKEN` | Bearer for admin APIs when server sets `THEMIS_WEB_TOKEN` | unset |

## Pages

| Route | Role |
|-------|------|
| `/playground` | Reply debugging |
| `/kb` | Knowledge + QA templates |
| `/sessions` | Conversations |
| `/traces/[id]` | Trace waterfall |
| `/evals` | Eval board (G-themis / G-demo) |
| `/observability` | Trace list |
| `/settings` | API connection health + **group policy** editor (`GET`/`PUT /v1/group/config`) |

Group policy UI edits the fields in [#15](https://github.com/starcloud530/open-themis/issues/15). Against a real server, `PUT` validates and persists to `assets/{groupId}/config.yaml` (hot-reloaded in-process; survives restart). When the server sets `THEMIS_WEB_TOKEN`, admin read/write APIs require matching `NEXT_PUBLIC_THEMIS_WEB_TOKEN` ([#19](https://github.com/starcloud530/open-themis/issues/19), [#35](https://github.com/starcloud530/open-themis/issues/35)). Mock keeps an in-memory store aligned with `examples/*/config.yaml`.
