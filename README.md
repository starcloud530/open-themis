**English** | [简体中文](./README.zh-CN.md)

<div align="center">

<img src="./brand/social-preview.jpg" alt="Themis — Eval-gated AI Customer Service Framework" width="100%" />

# Themis

**Eval-gated AI Customer Service Framework**

*Agent-based CS with hard gates, evidence discipline, and P0 eval suites in CI.*

[![License](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](./LICENSE)
[![Node](https://img.shields.io/badge/Node-%3E%3D22-green.svg)](https://nodejs.org)
[![CI](https://img.shields.io/badge/CI-GitHub%20Actions-lightgrey)](./.github/workflows/ci.yml)

[![Docs](https://img.shields.io/badge/Docs-starcloud530.github.io-0A7EA4?logo=readthedocs&logoColor=white)](https://starcloud530.github.io/open-themis/)

Every outbound reply must carry evidence, pass a deterministic hard gate, and survive P0 eval suites — **“don’t know, don’t reply”** is verifiable, not a slogan.

**Product v1.1 · npm `0.1.0` technical preview** · brand assets in [`brand/`](./brand/)

</div>

---

## Why Themis

Most open-source AI support demos look good in a screenshot and hallucinate in production. Themis is built around one rule:

> **If it can’t ship through the gate, it doesn’t ship.**

| Capability | What it means |
|------------|---------------|
| **Agent + hard gate** | The CS node is a tool-calling agent (search templates / search KB / escalate). Before output leaves the node, a deterministic gate checks: was it `submit_reply`? Is evidence from this turn’s tool results? Did output guard pass? On failure, inject a warning and retry; when retries are exhausted, escalate to human. |
| **Evidence or escalate** | `submit_reply` must attach evidence (template family or KB chunk id) from real tool returns in the current turn; forged citations are rejected at the tool layer. |
| **Eval-gated releases** | Built-in suites (`must_abstain`, `cross_kb_isolation`, `template_hit`, `paraphrase_recall`, …) run in CI; P0 failures block merge. |
| **Per-group config** | `assets/{groupId}/config.yaml` deep-merges onto global config to toggle components (translate / intercept / guard) and agent params (tool pack, iteration budget, gate retries). |
| **Hard multi-KB isolation** | Tenant / business-line boundaries are invariant-tested in evals, not left to prompt luck. |
| **BYO model** | You bring an OpenAI-compatible LLM + embedding (framework pattern). Themis supplies the agent, hard gate, evidence, evals, and embedded vector index — not a hosted demo brain. |
| **CI offline mocks** | In-tree mock providers exist **only** for contributor tests and `pnpm eval:p0 --deps mock` — not the product quick start. |

## Quick start

Requires Node ≥ 22, pnpm, and **your** OpenAI-compatible LLM + embedding endpoint. Demo line: **Themis Helpdesk** (`G-themis`) — CS for *this* repo, using docs-distilled templates/KB.

```bash
pnpm install
cp config.example.yaml config.local.yaml
# edit llm.* and embedding.*

pnpm demo                                         # seed G-themis + one real reply
pnpm cli --group G-themis "What is the hard gate?"

pnpm dev                                          # API :8080
NEXT_PUBLIC_USE_MOCK=0 pnpm web                   # :3100/playground → G-themis

pnpm typecheck && pnpm test
pnpm eval:p0 --deps mock --allow-known-failures   # CI mechanism gate only
```

Walkthrough: [docs/getting-started.md](./docs/getting-started.md). Stack (what you bring vs what Themis runs): [docs/guides/local-stack.md](./docs/guides/local-stack.md).

## Architecture

Outer layer: deterministic control flow. Inner CS node: metis-based tool-calling agent.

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
        AG["runAgentLoop (@themis/metis-core)"] --> T1[search_templates]
        AG --> T2[search_kb]
        AG --> T3[escalate_to_human]
        AG --> T4["submit_reply (evidence required)"]
        MEM[(memory: session history)] --> AG
    end
```

`input_type` contract:

| Value | Meaning |
|-------|---------|
| `0` | Auto-reply (template evidence; `matched_type` is template family) |
| `1` | Escalate to human (abstain, intercept, gate failure, …) |
| `2` | Escalate with AI suggestion (KB-evidence-backed generated reply) |

Session layer (8s merge window, human takeover) wraps `runReply` at the channel entry via `fsm` / `conversation`; the evals runner also drives `runReply` directly. See [`packages/core/src/flow.ts`](./packages/core/src/flow.ts).

## Repository map

| Path | Purpose |
|------|---------|
| [`packages/`](./packages/) | Library monorepo (`@themis/*`): contracts, core flow, metis-core/protocol, agent node + hard gate, harness tool pack, rag, guard, channel, store, mocks, … |
| [`apps/`](./apps/) | Runnable apps: `server`, `cli`, `web` ([developer playground / ops console (preview)](./apps/web/README.md)), `widget`, `runtime` (dependency wiring) |
| [`evals/`](./evals/) | Eval suites, datasets, runner, P0 CI gate — first-class citizen |
| [`examples/`](./examples/) | Demo assets; **`G-themis`** = project self-serve helpdesk; `G-demo` = mechanism/eval line |
| [`deploy/`](./deploy/) | `docker-compose` and deployment scaffolding |
| [`docs/`](./docs/) | User docs — edit Markdown in `docs/`; live site at [starcloud530.github.io/open-themis](https://starcloud530.github.io/open-themis/) |

`assets/` holds local business config and templates / KB — **not committed**; seed with `pnpm demo:setup`. Internal business data and industrial benchmarks were moved out; see [docs/INTERNAL.md](./docs/INTERNAL.md).

This directory (`open-themis`) is the **English-first public internationalization tree** copied from the internal `themis/` workspace. See [OPEN.md](./OPEN.md).

## Documentation

**Live docs:** [https://starcloud530.github.io/open-themis/](https://starcloud530.github.io/open-themis/) · local preview: `pnpm docs:dev` (or `pnpm docs:build && pnpm docs:preview`)

| Doc | Topic |
|-----|-------|
| [docs/README.md](./docs/README.md) | Doc index (concepts / guides / API) |
| [docs/getting-started.md](./docs/getting-started.md) | 5-minute path: install → Themis Helpdesk → CLI / playground |
| [apps/web/README.md](./apps/web/README.md) | Developer playground / ops console (preview); epic [#14](https://github.com/starcloud530/open-themis/issues/14) |
| [examples/G-themis/README.md](./examples/G-themis/README.md) | Dogfooding helpdesk assets (docs → KB) |
| [docs/concepts/architecture.md](./docs/concepts/architecture.md) | Outer flow + inner agent + hard gate |
| [docs/concepts/input-type.md](./docs/concepts/input-type.md) | `input_type` 0/1/2 and human collaboration |
| [docs/concepts/evidence-and-gate.md](./docs/concepts/evidence-and-gate.md) | Evidence collection and hard gate |
| [docs/concepts/multi-kb-isolation.md](./docs/concepts/multi-kb-isolation.md) | Multi-KB / business-line isolation |
| [docs/concepts/eval-gate.md](./docs/concepts/eval-gate.md) | P0 eval gate |
| [docs/guides/evals.md](./docs/guides/evals.md) | Run P0 gate and read reports |
| [docs/guides/self-hosting.md](./docs/guides/self-hosting.md) | Docker deploy and config |
| [examples/G-demo/README.md](./examples/G-demo/README.md) | Demo group assets |
| [deploy/README.md](./deploy/README.md) | Compose deploy notes |
| [evals/README.md](./evals/README.md) | Evals layout and runner |

Chinese readers: [docs/zh-CN/](./docs/zh-CN/) and [README.zh-CN.md](./README.zh-CN.md).

## Evals

```bash
pnpm eval:p0                        # full P0 gate on real deps
pnpm eval:p0 --deps mock            # offline mechanism regression (same as CI)
pnpm eval:p0 --group G-demo         # single demo group
```

Suites assert both the reply contract and evidence submitted by the agent (`reply_family_match` reads evidence family; gold text similarity is advisory — the agent may rewrite approved templates). Reports go to `evals/reports/` (gitignored).

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md). Every PR must pass CI’s three gates: `typecheck`, `vitest`, mock P0 (`pnpm eval:p0 --deps mock --allow-known-failures`). Changelog: [CHANGELOG.md](./CHANGELOG.md).

## License

[Apache-2.0](./LICENSE)
