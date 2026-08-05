# G-themis — Themis Helpdesk (dogfooding demo)

This business line is **customer support for the Themis project itself**.

Templates and KB are distilled from this repository’s docs (install, architecture, eval gate).
Use it to:

1. **Showcase** Themis (the bot that answers is Themis)
2. **Onboard** contributors (ask the bot how to run / contribute)
3. **Test** locally in CLI or the web playground

```
G-themis/
├── config.yaml
├── qa.jsonl          # approved FAQ families about Themis
└── kb/               # markdown chunks from project docs
    ├── getting-started.md
    ├── architecture.md
    └── eval-gate.md
```

## Try it

Bring your own OpenAI-compatible LLM + embedding (framework quick start — no demo brain shipped).

```bash
pnpm install
cp config.example.yaml config.local.yaml   # set llm.* and embedding.*
pnpm demo:setup                            # or: cp -r examples/G-themis assets/G-themis
pnpm demo
pnpm cli --group G-themis --message "How do I get started?"

# Browser playground
pnpm dev                                                              # :8080
NEXT_PUBLIC_USE_MOCK=0 pnpm --filter @themis/web dev                  # :3100/playground
```

Ask: “What is the hard gate?”, “Do I need Docker?”, “How do I run eval:p0?”.

CLI `--mock` is CI-only; see [docs/guides/local-stack.md](../../docs/guides/local-stack.md).
