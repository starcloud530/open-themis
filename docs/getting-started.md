# Getting started

Local path in about 5 minutes: configure **your** model → Themis Helpdesk → CLI or browser playground.

Themis is a **framework**. Like other agent frameworks, quick start expects an OpenAI-compatible LLM and embedding endpoint that **you** provide. We do not ship a demo model or fake vectors as the product path.

The demo line **G-themis** is customer support **for this repository** (install, architecture, eval gate) — dogfooding.

Stack inventory: [guides/local-stack.md](./guides/local-stack.md).

[简体中文](./zh-CN/getting-started.md)

## Prerequisites

- Node ≥ 22
- pnpm (`pnpm@10`)
- An OpenAI-compatible **LLM** + **embedding** endpoint (API key or self-hosted URL)

## 1. Install

```bash
pnpm install
```

## 2. Configure your models

```bash
cp config.example.yaml config.local.yaml
```

Set at least:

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
```

`embedding.api_key` falls back to `llm.api_key` when empty. Details: [guides/config.md](./guides/config.md) and [guides/local-stack.md](./guides/local-stack.md).

## 3. Seed Themis Helpdesk

```bash
pnpm demo:setup
# equivalent: cp -r examples/G-themis assets/G-themis
```

See [examples/G-themis/README.md](../examples/G-themis/README.md).

## 4. First conversation

```bash
pnpm demo
# or:
pnpm cli --group G-themis --message "How do I get started with Themis?"
pnpm cli --group G-themis "What is the hard gate?"
```

`pnpm demo` refuses to run if `llm` / `embedding` are still `mock`. Expected: tools → evidence → hard gate → `input_type=0` (or escalate when the gate says so).

## 5. Browser playground (ops console preview)

The web app is a **developer playground / ops console (preview)** — for local try-out, KB/session/trace inspection, and eval views. It is **not** a production admin console or IAM surface. See [apps/web/README.md](../apps/web/README.md) and epic [#14](https://github.com/starcloud530/open-themis/issues/14).

```bash
pnpm dev                                          # API :8080
NEXT_PUBLIC_USE_MOCK=0 pnpm web                   # UI :3100
```

Open [http://localhost:3100/playground](http://localhost:3100/playground), group `G-themis`.

(`NEXT_PUBLIC_USE_MOCK` only controls **UI fixture data**, not the server LLM.)

## 6. Docs preview (optional)

```bash
pnpm docs:serve
# → http://localhost:4173
```

## 7. Contributor / CI gates (not product try-it)

```bash
pnpm typecheck && pnpm test
pnpm eval:p0 --deps mock --allow-known-failures   # mechanism + safety, offline
pnpm eval:p0                                      # real deps — release blocker
```

CLI `--mock` is for wiring checks in CI/dev only — do not use it as the advertised quick start.

## Next steps

| Topic | Doc |
|-------|-----|
| Local stack (BYO model) | [guides/local-stack.md](./guides/local-stack.md) |
| Architecture | [concepts/architecture.md](./concepts/architecture.md) |
| `input_type` | [concepts/input-type.md](./concepts/input-type.md) |
| Config | [guides/config.md](./guides/config.md) |
| Self-hosting | [guides/self-hosting.md](./guides/self-hosting.md) |
| Reply API | [api/reply.md](./api/reply.md) |
