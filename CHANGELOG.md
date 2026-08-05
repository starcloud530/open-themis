# Changelog

Notable changes for the **public Themis repository**. Product generation and npm package version may diverge; see [docs/changelog-notes.md](./docs/changelog-notes.md).

## [0.1.0] — Product v1.1 technical preview

### Positioning

- **Eval-gated** open-source AI customer service: outer deterministic flow + inner CS agent + hard gate (evidence required)
- Built-in P0 eval suites and CI three gates (`typecheck` / `vitest` / mock `eval:p0`)
- Sanitized demo group `examples/G-demo`; mechanism eval lines `G-demo` / `G-alt`

### Included

- Monorepo: `packages/*`, `apps/{server,cli,web,widget,runtime}`, `evals/`
- HTTP: prefer `POST /api/v1/reply`; compatible `POST /v1/reply`, SSE, v0.0 paths
- Docs: `docs/` getting started / concepts / guides / API
- Deploy: `deploy/docker-compose.yml` scaffolding (image placeholders — not production one-click delivery)

### Known limitations (technical preview)

- Docker images and lite/Helm not officially released yet
- First public push should use a clean tree (see `docs/INTERNAL.md`)
- English README / doc site / demo GIFs — this `open-themis` tree addresses the doc surface

### Not in the public tree

Internal business assets, Lark ops snapshots, industrial benchmarks, and integration drafts moved to private archive.
