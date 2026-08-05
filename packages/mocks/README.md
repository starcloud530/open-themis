# @themis/mocks — 离线依赖组装

为 evals CI 闸门提供**零外部服务**的 `ThemisDeps`：`buildMockDeps()` 内置种子话术、内存 memory、脚本化 LLM 等。

- 话术族覆盖有限 → 命中类 P0 套件在严格模式下会红；配合 `--allow-known-failures` 仅豁免「能力缺口」
- 安全类套件（`must_abstain*`、`cross_kb_isolation`）**永不豁免**

真实环境组装见 `apps/runtime`；本包仅供测试与 `pnpm eval:p0 --deps mock`。
