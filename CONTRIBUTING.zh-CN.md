# 参与贡献 Themis

感谢关注！本文说明本地环境、项目约定，以及 PR 必须通过的检查。

[English](./CONTRIBUTING.md)

## 环境准备

```bash
# Node >= 22，pnpm >= 10
pnpm install
pnpm typecheck && pnpm test
```

默认离线可跑（mock LLM / embedding）。使用真实模型时，复制 `config.example.yaml` 为 `config.local.yaml`（已 gitignore），填入 OpenAI 兼容端点。

## 项目结构

- `packages/*` — 库，统一 `@themis/*` scope，TypeScript ESM，`exports` 指向 `src/`（开发期无 build 步骤）。
- `apps/*` — 可运行程序（server / cli / web / widget / runtime）。
- `evals/` — 评测框架与 P0 套件，与生产代码同级对待。
- 接口优先：类型与 Zod schema 在 `packages/contracts`；先改契约，再改实现。

## 不可妥协的规则

1. **禁止削弱 P0 套件过关。** 阈值或断言必须变更时，在 PR 中说明原因并经审查。
2. **证据纪律。** Agent 可改写核准话术，但 `submit_reply` 的证据必须来自真实工具结果；勿绕过 collector。
3. **组隔离。** 任何可能跨 `group_id` 泄漏内容的改动，须在 `cross_kb_isolation` 中有测试。
4. **Token 统计** 仅用 provider 回报用量，不混入本地估算。
5. **仓库内无密钥、无真实业务资产。** 密钥放 `config.local.yaml` / 环境变量；真实资产放 gitignored 的 `assets/`；演示材料在 `examples/`。

## 文档

用户文档位于 [`docs/`](./docs/)（英文）与 [`docs/zh-CN/`](./docs/zh-CN/)（简体中文）。直接编辑这些 Markdown 文件即可，无需维护第二套内容树。合并到 `main` 后，[GitHub Pages 站点](https://starcloud530.github.io/open-themis/) 会自动重新构建。

本地预览：

```bash
pnpm docs:dev          # 热更新
pnpm docs:build        # 静态输出 → docs/.vitepress/dist
pnpm docs:preview      # 预览构建结果
```

## PR 检查清单

CI（`.github/workflows/ci.yml`）运行以下**三闸门**；提交前请在本地先跑：

```bash
pnpm typecheck
pnpm test
pnpm eval:p0 --deps mock --allow-known-failures
```

- PR 保持聚焦，一次一个逻辑变更。
- 新行为需要测试（单元用 vitest；影响回复质量 / 安全则加 eval case）。
- `packages/contracts` 的公开 API 需有文档注释。

## Commit 风格

简短祈使句主题，正文说明**为什么**；相关 Issue 可引用。

## 行为准则

参与本项目即表示同意遵守 [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)。
