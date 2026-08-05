# AGENTS.md — Repository guide for AI coding assistants

> One-page map: where to edit, what to avoid, what gates apply.

[简体中文](./docs/zh-CN/AGENTS.md)

## Repository map (public tree)

| Path | Role |
|------|------|
| `packages/` | Libraries: `contracts` (schemas), `core` (`runReply` outer flow), `agent` (CS node + hard gate), `metis-core` / `metis-protocol`, `harness`, `rag`, `guard`, `channel`, `store`, `mocks`, … |
| `apps/` | `server` (HTTP API), `cli`, `web`, `widget`, `runtime` (dependency wiring) |
| `evals/` | P0 suites, datasets, runner — same source as CI gate |
| `examples/` | Sanitized demos (`G-demo`); copy to `assets/` for local use |
| `deploy/` | `docker-compose` |
| `docs/` | User docs and architecture |

**Not committed:** `assets/` (local business lines), `config.local.yaml`, secrets, `evals/reports/`, `benchmark/`.  
**Moved out:** third-party clones, real business assets, internal industrial evals — see [docs/INTERNAL.md](./docs/INTERNAL.md).

## Architecture (trust the code)

- **Main path:** `packages/core/src/flow.ts` → `runReply` — intercept → (optional) translate → memory → **CS agent node** (inner metis tool loop + **hard gate retries**) → finish.
- **Do not** document Answerability Gate or a standalone workflow DSL as the main path; outer flow is deterministic, inner layer is agent + hard gate.
- **Evidence:** `submit_reply` must attach evidence from this turn’s tool returns; harness collector validates — do not bypass.
- **`input_type`:** `0` auto-reply · `1` escalate · `2` escalate + AI suggestion (KB evidence).
- Group config: `assets/{groupId}/config.yaml` deep-merges onto global config.

## CI three gates (do not weaken P0)

`.github/workflows/ci.yml` and local pre-PR:

```bash
pnpm typecheck
pnpm test
pnpm eval:p0 --deps mock --allow-known-failures
```

- **Never** lower P0 thresholds or drop assertions to pass tests; safety suites (`must_abstain`, `cross_kb_isolation`) accept no waivers.
- No separate `eval-gate.yml`; the eval gate is the Eval P0 step in `ci.yml`.

## Doc entry points

- User home: [README.md](./README.md)
- Doc index: [docs/README.md](./docs/README.md)
- Contributing: [CONTRIBUTING.md](./CONTRIBUTING.md)

When changing user-visible behavior, update `docs/` (see docs/README.md conventions).

## Habits when editing code

1. Contracts first: `packages/contracts` types and Zod schemas.
2. Tests for new behavior: vitest for units; eval cases when reply quality / safety changes.
3. Token usage from provider reports only — no local estimates.
4. Do not commit real `assets/` or secrets in demos / PRs.

## Brand / binary assets (do not bloat git)

- Prefer **SVG** in README (`brand/logo.svg`). Keep raster only when GitHub UI requires upload.
- Any new `brand/*.{png,jpg,webp}` must be **≤ 20 KB per file** before `git add` (quantize / resize; social banner JPEG OK, prefer short aspect ~3.5:1).
- **Never** commit multi‑MB AI-exported PNGs. If already pushed: rewrite history only after temporarily relaxing branch protection (or using admin bypass); do **not** delete/recreate the GitHub repo just to shrink blobs.
- Document uploads for maintainers in [`brand/README.md`](./brand/README.md); Social preview / profile avatar are set in GitHub Settings (API cannot always set them).

## Branch protection (`main`) — maintainer policy

Configured via GitHub classic branch protection (not optional UI fluff):

| Rule | Setting | Why |
|------|---------|-----|
| Force push | **off** | Keep history linear for collaborators / Dependabot |
| Delete branch | **off** | Never drop `main` |
| Required status check | **`gate`** (CI job in `.github/workflows/ci.yml`) | Same three gates as local: typecheck + test + eval P0 |
| Require branch up to date | **on** (`strict`) | Merge only on current `main` + green `gate` |
| Pull request | **required**, approving reviews **0** | Changes land via PR; solo maintainer need not collect reviews |
| Enforce for admins | **off** | Repo admin (agent / owner) may direct-push or emergency-bypass; do not use casually |

**Default workflow after takeover:** feature branch → PR → wait for `gate` green → squash/merge. Do not weaken CI to unblock merges.

Inspect / change:

```bash
gh api repos/starcloud530/open-themis/branches/main/protection
# UI: Settings → Branches → Branch protection rules → main
```

## Issues & PRs — update / close norms (maintainer + agent)

Use `gh` against `starcloud530/open-themis`. Prefer **comment → then close/merge**; never silent-close. Keep threads actionable and linked.

### Work tracking: issue-first (optimizations & backlog)

**All subsequent work items — especially optimizations, refactors, docs/DX polish, CI hardening, Dependabot follow-ups — start as a GitHub Issue** before (or at the same time as) coding. Issues are both the **record** and the **schedule/backlog**.

| Rule | Detail |
|------|--------|
| Open first | Before implementing an optimization (or non-trivial change), `gh issue create` with problem, acceptance criteria, and rough priority (`P0`/`P1`/`P2` in title or body). Label appropriately (`enhancement`, `bug`, `docs`, …). |
| One issue ↔ one deliverable | Prefer one shippable outcome per issue; split large themes into child issues rather than a mega-issue. |
| PR links issue | Every PR that does the work must reference `Fixes #N` (full resolve) or `Refs #N` (partial). No drive-by `main` commits for tracked work without an issue. |
| Close only when done | **Close an issue only after the fix/optimization is on `main`** (merge with `Fixes #N`, or explicit close citing the merge). Opening a PR ≠ done. |
| Not planned | Closing without shipping is allowed only as **not planned** (dup / OOS / won't fix), with a comment — not as a shortcut to clear the board. |
| Chat ≠ tracker | User/agent chat may decide priority; the durable backlog lives in Issues. If we agree an optimization in chat, open the issue in the same turn. |

Trivial typos / single-line doc fixes may skip a dedicated issue only when the user explicitly says so; default remains issue-first.

### Issues

| Action | When | How |
|--------|------|-----|
| Triage | New or revived issue | Label (`bug` / `enhancement` / `question` / `docs` / `dependencies`); one-line ack if it will wait; note priority/schedule in comment if known |
| Update | Work started or blocked | Comment status + next step; link the PR with `Fixes #N` / `Refs #N` |
| Close as **completed** | Fixed on `main` | Prefer auto-close via merge commit/`Fixes #N`. Else `gh issue close N --comment "…"` citing the merge commit or PR |
| Close as **not planned** | Dup / OOS / won't fix / obsolete | `gh issue close N --reason "not planned" --comment "…"` with why + pointer (dup issue, docs, discussion) |
| Reopen | Close was wrong or regresses | `gh issue reopen N` + comment explaining |

**Do not** close an issue solely because a PR exists — wait until the fix is on `main` (or explicitly defer with “not planned”).  
**Do not** leave “fixed” issues open after merge; close within the same maintainer turn.

### Pull requests

| Action | When | How |
|--------|------|-----|
| Update | Author needs change / CI red | Review comment or `gh pr comment`; request re-run after push; do not merge red `gate` |
| Merge | `gate` green, branch current, scope OK | Prefer **squash merge**; title = final commit subject. `gh pr merge N --squash --delete-branch` |
| Close without merge | Abandoned / wrong approach / superseded | `gh pr close N --comment "…"` (why + alternative PR or issue). Delete head branch if in-repo |
| Dependabot | Version bump PRs | Merge only if `gate` green and change is low-risk; otherwise close with comment (“blocked on CI”, “major — defer”, conflict with pin). Do not rubber-stamp majors that break typecheck/tests |
| Draft / WIP | Not ready | Leave open; do not merge; optional `draft` conversion |

**Merge checklist (agent):** scope matches title · no secrets/`assets/` · docs touched if user-visible · `gate` green · linked issues use `Fixes #N` when this PR fully resolves them.

### Cadence & hygiene

1. After merging a PR: confirm linked issues closed; if not, close them with a cite.
2. Stale: if no author activity **> 30 days** and no maintainer commitment, comment once, then close as not planned (issue) or close PR — unless labeled `keep-open`.
3. Security / vulnerability reports: follow [SECURITY.md](./SECURITY.md); do not discuss exploit detail in public issues before a fix lands.
4. Admin direct-push to `main` (bypass): still open/close related issues in the same turn; prefer PR path for anything non-trivial.

```bash
gh issue list -R starcloud530/open-themis
gh pr list -R starcloud530/open-themis
gh pr checks N -R starcloud530/open-themis
gh pr merge N -R starcloud530/open-themis --squash --delete-branch
gh issue close N -R starcloud530/open-themis --comment "Fixed in #<pr>."
```
