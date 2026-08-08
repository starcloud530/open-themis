# Configuration

Themis config is `config.example.yaml` at repo root deep-merged with per-group `assets/{groupId}/config.yaml`. Local secrets: `config.local.yaml` (gitignored).

**Today:** edit YAML on disk, or use **S1 preview tooling** ([epic #14](https://github.com/starcloud530/open-themis/issues/14)): `GET`/`PUT /v1/group/config` from the [developer playground / ops console (preview)](../../apps/web/README.md) validates and persists group policy to `assets/{groupId}/config.yaml`. Optional Bearer auth via `THEMIS_WEB_TOKEN` ([#19](https://github.com/starcloud530/open-themis/issues/19)).

[简体中文](./zh-CN/guides/config.md)

## Quick copy

```bash
cp config.example.yaml config.local.yaml
```

Or environment variables: `THEMIS_CONFIG`, `THEMIS_LLM_API_KEY`, `THEMIS_LLM_BASE_URL`, `THEMIS_LLM_MODEL`, `THEMIS_WEB_TOKEN`, `THEMIS_ASSETS_DIR`, …

`THEMIS_ASSETS_DIR` overrides the assets root (default `{repo}/assets`) for group discovery, group YAML, QA templates, and KB seed. Use a path **outside** the public clone for private business lines — see [local-stack.md](./local-stack.md#private-business-assets-themis_assets_dir).

Schema defaults stay **mock** so CI needs no keys. Product quick start (`pnpm demo`) requires real `llm` + `embedding` providers in `config.local.yaml`.

## Global config (`config.example.yaml`)

Infrastructure and shared defaults. Group files override matching keys via `deepMerge`.

### server

| Key | Default | Description |
|-----|---------|-------------|
| `server.port` | `8080` | HTTP API port |

### llm

| Key | Description |
|-----|-------------|
| `provider` | `mock` \| `openai` \| `anthropic` \| `ollama` \| `oneapi` |
| `base_url` | OpenAI-compatible endpoint |
| `api_key` | API key |
| `model` | e.g. `gpt-4o-mini` |

### embedding

| Key | Description |
|-----|-------------|
| `provider` | `mock` \| `openai` \| `byteplus` |
| `model` / `dimension` | Changing model or dimension requires clearing `storage.data_dir` and re-indexing |

### storage

| Key | Description |
|-----|-------------|
| `driver` | `memory` \| `mongo` |
| `data_dir` | Embedded vector store directory |
| `mongo_uri` | Mongo connection string when `driver: mongo` |

### conversation (global default)

| Key | Default | Description |
|-----|---------|-------------|
| `merge_window_seconds` | `8` | Burst message merge window |
| `human_takeover_mutes_ai` | `true` | AI steps back after human takeover |

### rag (global default)

| Key | Description |
|-----|-------------|
| `top_k` | Retrieval count (`>= 1` on group schema) |
| `score_threshold` | Similarity threshold (`0`–`1` on group schema; hits below are dropped) |

### guard (global default)

| Key | Description |
|-----|-------------|
| `forbid_commitments` | Forbidden over-commitment phrases |
| `blacklist` | Additional blacklist terms |

### trace

| Key | Description |
|-----|-------------|
| `enabled` | Record traces |
| `langfuse_dual_write` | **Placeholder (phase-2).** When `true`, runtime bootstrap throws — `createLangfuseSink` is a no-op stub. Keep `false` until Langfuse ingestion ships. |

## Group policy (`assets/{groupId}/config.yaml`)

Per-business-line **policy knobs** (see `examples/G-demo/config.yaml`). Effective config = `deepMerge(global, group file)`.

### meta

| Key | Description |
|-----|-------------|
| `group_id` | Business line id (e.g. `G-demo`) |
| `name` | Display name |
| `locale` | Default locale hint |

### components (flow toggles)

| Key | Default | Description |
|-----|---------|-------------|
| `translate` | `true` | Run translate stage in outer flow |
| `intercept` | `true` | Run rule intercept before agent |
| `guard` | `true` | Run output guard after agent |

Disabled components are skipped; traces record `skipped`. These toggles are **not** the same as `agent.tools` (tool packs such as `kb` / `escalate`).

### agent

| Key | Default | Description |
|-----|---------|-------------|
| `model` | (global) | Optional per-group LLM model override |
| `max_iterations` | `6` | Max tool-calling iterations per run (`>= 1`) |
| `tools` | `templates`, `kb`, `escalate` | Harness tool packages (`submit_reply` always mounted). Open-source `knownToolPackages()`: `templates`, `kb`, `escalate`, `image2text`. Unknown names throw by default; pass `collectTools(..., { strict: false })` to warn + skip. `image2text` needs an injected `VisionClient`; without it the tool returns an English unavailable notice (no crash). |
| `system_prompt_suffix` | `""` | Business instructions appended to system prompt |
| `gate.max_retries` | `2` | Hard-gate failure restarts (excludes first run; `>= 0`) |
| `gate.require_evidence` | `true` | `submit_reply` must carry evidence from this turn |

### intercept (rule layer)

| Key | Description |
|-----|-------------|
| `blacklist` | Blocked terms |
| `whitelist` | Allowed terms (when used) |
| `to_human_patterns` | Match → escalate to human (rules beat LLM) |

### rag / guard / conversation (group overrides)

Same keys as global `rag`, `guard`, and `conversation` sections — group values win on merge.

## HTTP API (group config)

S1 adds read/write of the **group policy** object (not global `llm` / `embedding` secrets):

```
GET  /v1/group/config?group_id=<id>  → { "config": GroupConfig }
PUT  /v1/group/config?group_id=<id>  body GroupConfig → { "config": GroupConfig }
```

| Behavior | S1 (preview) |
|----------|----------------|
| `PUT` persistence | Writes validated `GroupConfig` to `assets/{groupId}/config.yaml` (same path as manual edits) |
| Hot reload | **In-process:** cache updates immediately — subsequent `resolve` / `GET` / `reply` see new config without restart |
| Cold reload | **Process restart:** new resolver loads from disk (`assets/{groupId}/config.yaml` deep-merged with global config) |
| Secrets | **Not** exposed — no `llm.api_key` / `embedding.api_key` in `GroupConfig`; PUT never writes global secret fields |
| Auth | When `THEMIS_WEB_TOKEN` is set, admin `GET`/`PUT` (and other mutates) require `Authorization: Bearer <token>`; unset = open (local / CI). Web client: `NEXT_PUBLIC_THEMIS_WEB_TOKEN` |
| UI | Settings → Group policy: pipeline-stage cards (enable/disable + params), including `agent.tools` / `max_iterations` / `rag.*` / `conversation.*` ([#43](https://github.com/starcloud530/open-themis/issues/43), [#40](https://github.com/starcloud530/open-themis/issues/40)). Ops guide: [group-policy-ui.md](./group-policy-ui.md) |

On startup, the server loads `assets/{groupId}/config.yaml` from disk. A `PUT` updates the in-process cache **and** overwrites the group file so changes survive restart.

### Web admin token (`THEMIS_WEB_TOKEN`)

Optional shared secret for **admin** APIs (group config, KB, QA templates, eval cases, sessions, traces, groups). When **unset or empty**, no auth is required — local dogfood and CI stay unchanged.

| Variable | Where | Purpose |
|----------|-------|---------|
| `THEMIS_WEB_TOKEN` | Server (`apps/server`) | Enable Bearer auth on admin reads and writes when set |
| `NEXT_PUBLIC_THEMIS_WEB_TOKEN` | Web (`apps/web`) | Send `Authorization: Bearer …` on admin requests; must match server token |

Example:

```bash
export THEMIS_WEB_TOKEN=change-me-in-production
export NEXT_PUBLIC_THEMIS_WEB_TOKEN=change-me-in-production
```

`GET` endpoints for CS runtime (`/healthz`, `/v1/reply`, `/v1/reply/stream`, `/v1/webhook`, template search) remain open. Admin reads (sessions, traces, KB, QA, groups, group config, evals) require Bearer when the token is set.

## Docker Compose

Compose uses `deploy/config.yaml` (copied from `config.example.yaml`). Path is repo-root `config.example.yaml`, not `config/config.example.yaml`.

See [self-hosting.md](./self-hosting.md).

## Related docs

- [group-policy-ui.md](./group-policy-ui.md) — ops: change business rules in Settings (no secrets)
- [apps/web/README.md](../../apps/web/README.md) — playground / ops console (preview)
- [concepts/architecture.md](../concepts/architecture.md) — how config drives flow
- [concepts/multi-kb-isolation.md](../concepts/multi-kb-isolation.md) — multi `group_id` asset layout
- Epic [#14](https://github.com/starcloud530/open-themis/issues/14) — S1 web / config preview track
