# Getting started with Themis

Themis is an eval-gated AI customer service framework. The recommended first experience is **Themis Helpdesk** (`G-themis`): the product answers questions about itself.

Themis is a **framework**: you bring an OpenAI-compatible LLM and embedding endpoint. Local quick start does not ship a demo model or fake vectors.

## Requirements

- Node.js ≥ 22
- pnpm ≥ 10
- Your OpenAI-compatible LLM + embedding (API key or self-hosted URL)

## Install and chat (CLI)

```bash
pnpm install
cp config.example.yaml config.local.yaml
# set llm.* and embedding.*
cp -r examples/G-themis assets/G-themis
pnpm demo
# or: pnpm cli --group G-themis --message "How do I get started?"
```

## Open in the browser

The web UI is a **developer playground / ops console (preview)** — not production admin. See [apps/web/README.md](../../../apps/web/README.md).

```bash
# terminal 1 — API
pnpm dev

# terminal 2 — developer playground / ops console (preview)
NEXT_PUBLIC_USE_MOCK=0 pnpm --filter @themis/web dev
```

Open `http://localhost:3100/playground`, select group `G-themis`, and ask about install, hard gate, or evals.

## Contributor / CI gates

```bash
pnpm typecheck && pnpm test
pnpm eval:p0 --deps mock --allow-known-failures
```

`--mock` and mock providers are for CI mechanism checks only — not the product quick start.
