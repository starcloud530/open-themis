# Multi-KB / business-line isolation

Themis partitions by `group_id`. Each request’s retrieval, template library, and eval reports are **line-independent**; cross-line bleed is a P0 veto.

Public demos use two sanitized lines: `G-demo` and `G-alt` (see `evals/datasets/cross_kb_isolation.jsonl`).

[简体中文](./zh-CN/concepts/multi-kb-isolation.md)

## Isolation boundaries

| Dimension | Mechanism |
|-----------|-----------|
| Request routing | `group_id` selects config, qa, kb under `assets/{groupId}/` |
| Retrieval scope | `search_templates` / `search_kb` only access this group’s assets |
| Evals | Reports per group — do not merge accuracy across lines |
| Gate | `cross_kb_isolation` suite must pass 100% |

## Typical must-refuse scenario

**User on line A asks about content that only exists on line B** → must not output line B’s answer family (escalate or safe refusal).

## Configure multiple business lines

```bash
assets/
├── G-demo/          # copy from examples/G-demo
│   ├── config.yaml
│   ├── qa.jsonl
│   └── kb/
└── your-group/
    └── ...
```

Demo:

```bash
cp -r examples/G-demo assets/G-demo
pnpm cli --group G-demo --message "how do i cancel my subscription?" --mock
```
