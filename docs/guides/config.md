# Configuration

Themis config is `config.example.yaml` at repo root deep-merged with per-group `assets/{groupId}/config.yaml`. Local secrets: `config.local.yaml` (gitignored).

[简体中文](./zh-CN/guides/config.md)

## Quick copy

```bash
cp config.example.yaml config.local.yaml
```

Or environment variables: `THEMIS_CONFIG`, `THEMIS_LLM_API_KEY`, `THEMIS_LLM_BASE_URL`, `THEMIS_LLM_MODEL`, …

Schema defaults stay **mock** so CI needs no keys. Product quick start (`pnpm demo`) requires real `llm` + `embedding` providers in `config.local.yaml`.

## Global config (`config.example.yaml`)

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

### conversation

| Key | Default | Description |
|-----|---------|-------------|
| `merge_window_seconds` | `8` | Burst message merge window |
| `human_takeover_mutes_ai` | `true` | AI steps back after human takeover |

### rag

| Key | Description |
|-----|-------------|
| `top_k` | Retrieval count |
| `score_threshold` | Similarity threshold |

### guard

| Key | Description |
|-----|-------------|
| `forbid_commitments` | Forbidden over-commitment phrases |
| `blacklist` | Additional blacklist terms |

### trace

| Key | Description |
|-----|-------------|
| `enabled` | Record traces |
| `langfuse_dual_write` | Optional Langfuse dual-write |

## Group config (`assets/{groupId}/config.yaml`)

Override examples (see `examples/G-demo/config.yaml`):

- `components.intercept` / `translate` — component toggles
- Agent tool pack, iteration budget, gate retry count
- Per-group rag / guard overrides

Effective config = `deepMerge(global, group file)`.

## Docker Compose

Compose uses `deploy/config.yaml` (copied from `config.example.yaml`). Path is repo-root `config.example.yaml`, not `config/config.example.yaml`.

See [self-hosting.md](./self-hosting.md).

## Related docs

- [concepts/architecture.md](../concepts/architecture.md) — how config drives flow
- [concepts/multi-kb-isolation.md](../concepts/multi-kb-isolation.md) — multi `group_id` asset layout
