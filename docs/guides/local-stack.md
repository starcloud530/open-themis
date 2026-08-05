# Local quick-start stack

What local install runs, and what **you** must bring. Themis is a **framework**: it does not host or mock a product LLM for try-it.

[简体中文](../zh-CN/guides/local-stack.md)

Referenced from [getting-started.md](../getting-started.md).

## Intent (framework posture)

| Layer | Who provides it |
|-------|-----------------|
| Agent loop, hard gate, evidence, evals | **Themis** (this repo) |
| LLM (chat / tool-calling) | **You** — any OpenAI-compatible endpoint (cloud, oneapi, self-hosted, …) |
| Embedding (real vectors for RAG) | **You** — usually the same provider family (`openai` / `byteplus`) |
| Vector index on disk | **Themis** — embedded `@zvec/zvec` + `@ladybugdb/core` under `./data` (no Qdrant install) |
| Demo business line | **Themis** — `examples/G-themis` (Helpdesk about this project) |

Same pattern as other agent frameworks: clone → configure your model keys → run. We do **not** market mock LLM or fake embeddings as the product experience.

**Mock** (`llm.provider: mock`, `embedding.provider: mock`, CLI `--mock`, `pnpm eval:p0 --deps mock`) is for **CI and contributor mechanism gates only**.

## What stays light locally

Local quick start still avoids heavy infra:

| Concern | Local default | Notes |
|---------|---------------|-------|
| Process | Single Node ≥ 22 | pnpm workspace |
| API | Hono `:8080` | `pnpm dev` |
| UI | Next.js playground `:3100` | `NEXT_PUBLIC_USE_MOCK=0 pnpm web` against live API |
| Store | `storage.driver: memory` | Optional later: `mongo` |
| Vectors | Embedded zvec in `./data` | No Docker / Qdrant / Milvus required |
| Demo KB | Small `G-themis` | Enough to dogfood docs; not production scale |

Answer quality and recall follow **your** model and embedding choice — the framework only enforces gate / evidence / isolation.

## Runtime & toolchain

| Layer | Stack |
|-------|--------|
| Language | TypeScript (ESM) |
| Runtime | Node.js ≥ 22 |
| Package manager | pnpm 10 (workspace monorepo) |
| Dev runner | `tsx` (CLI / server) |
| Gates | `tsc`, Vitest, `pnpm eval:p0` |

## App entrypoints

| Entry | Stack | Default port |
|-------|--------|--------------|
| CLI (`pnpm cli` / `pnpm demo`) | Node + NDJSON event stream | stdout |
| HTTP API (`pnpm dev`) | **Hono** + `@hono/node-server` | `:8080` |
| Web playground (`pnpm web`) | **Next.js 16** + **React 19** + **Tailwind CSS 4** | `:3100` |
| Docs preview (`pnpm docs:serve`) | `serve` over `docs/` | `:4173` |

## In-tree Themis packages

| Concern | Package / mechanism |
|---------|---------------------|
| Contracts & config | `@themis/contracts`, YAML |
| Outer control flow | `@themis/core` (`runReply`) |
| Agent + tools | `@themis/metis-core`, `@themis/agent`, harness |
| Hard gate / guard / intercept | gate in agent path, `@themis/guard`, `@themis/intercept` |
| Memory / session | `@themis/memory` (memory by default) |
| Store | `@themis/store` (memory by default) |
| RAG | `@themis/rag` + `@zvec/zvec` + `@ladybugdb/core` |
| AI clients | `@themis/ai` — **your** `llm` / `embedding` providers |
| Wiring | `@themis/runtime` |

## Required config (product quick start)

```bash
cp config.example.yaml config.local.yaml
```

Minimum:

```yaml
llm:
  provider: openai
  base_url: https://api.openai.com/v1
  api_key: "..."
  model: gpt-4o-mini

embedding:
  provider: openai
  model: text-embedding-3-small
  dimension: 1536

storage:
  driver: memory
  data_dir: ./data
```

Env overrides: `THEMIS_LLM_API_KEY`, `THEMIS_LLM_BASE_URL`, `THEMIS_LLM_MODEL`, and the `THEMIS_EMBED_*` equivalents. See [config.md](./config.md).

Changing embedding model or dimension: delete `storage.data_dir` and re-ingest.

## CI-only mock (not try-it)

```bash
pnpm eval:p0 --deps mock --allow-known-failures
pnpm cli --group G-themis "..." --mock   # contributor wiring check only
```

Do not present these as the download-and-try product path.

## Next

- Walkthrough: [getting-started.md](../getting-started.md)
- Deploy / durable store: [self-hosting.md](./self-hosting.md)
