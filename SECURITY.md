# Security Policy

We take Themis security seriously. If you discover a vulnerability, **do not** discuss it in a public issue.

## Reporting

Report privately via **GitHub Security Advisories**:

Repository → **Security → Advisories → Report a vulnerability**.

Include reproduction steps, impact scope, and suggested fix (if any). We will acknowledge after confirmation and coordinate disclosure once a fix is ready.

Before a public remote is attached, use the maintainer’s private channel. **After the public remote is live, Security Advisories are the canonical path.**

## Scope

- Runtime and APIs in `packages/`, `apps/`, `evals/`
- Default config and deployment templates (`deploy/`, `config.example.yaml`)

Typically **out of scope**: vulnerabilities in third-party dependencies themselves (report upstream), config that only affects local mock demos, and issues that are already public with no practical impact.

## Security updates

Security fixes are announced via releases and [CHANGELOG.md](./CHANGELOG.md) / Advisories. Keep dependencies and deployment images up to date.

[简体中文 notes](./docs/zh-CN/INTERNAL.md) — internal archive boundaries (no production secrets in this tree).
