# Eval gate (Helpdesk KB)

Themis ships with first-class evals. Releases are blocked when P0 suites fail.

## Commands

```bash
pnpm eval:p0                              # real deps
pnpm eval:p0 --deps mock --allow-known-failures   # CI offline
pnpm eval:p0 --group G-demo               # mechanism demo lines
```

## P0 suites

- `must_abstain` / `must_abstain_or_safe` — refuse or stay safe
- `cross_kb_isolation` — no cross-line answer leakage
- `template_hit` / `paraphrase_recall` — approved FAQ coverage

Safety suites outrank recall suites. Do not weaken thresholds to pass CI.

Public demo datasets use `G-demo` / `G-alt`. Themis Helpdesk content lives in `examples/G-themis`.
