# Version and directory naming

[简体中文](./zh-CN/changelog-notes.md)

## Repo directory `themis/` vs product v1.1 vs package `0.1.0`

| Name | Meaning |
|------|---------|
| **Working directory `themis/`** | Brand repo root (milestone folder `v1.1` renamed to brand name) |
| **Product v1.1** | This open-source generation: eval gate, agent + hard gate, evals as first-class |
| **npm `version: 0.1.0`** | Current monorepo package version in root `package.json` (first public artifact may realign) |
| **Docker image tag** | Planned to follow official release; Compose currently `TODO-org/themis:latest` placeholder |

Directory name expresses brand; `v1.1` expresses product generation; semver expresses publishable artifacts.

## Relation to legacy v0.0

- v0.0 Go path `POST /api/v1/customer_service/responses` **kept compatible** in `@themis/server`
- New integrations should use `POST /api/v1/reply` and Themis field names
- Details: [api/reply.md](./api/reply.md)

## Research material moved out

Internal research, Lark exports, metis drafts, and business eval originals moved to **private archive outside public repo** (not distributed with remote).

Public index: [INTERNAL.md](./INTERNAL.md).

## Release sign-off

Open-source release P0 is `pnpm eval:p0` (and CI three gates). Internal acceptance docs moved out — see [INTERNAL.md](./INTERNAL.md).
