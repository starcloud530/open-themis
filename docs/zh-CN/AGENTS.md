[English](../../AGENTS.md) | **简体中文**

# AGENTS.md — 给 AI 编码助手的仓库指南

> 一页速览：改哪里、别碰什么、闸门是什么。

## 仓库地图（公开目录）

| 路径 | 职责 |
|------|------|
| `packages/` | 库：`contracts`（契约）、`core`（`runReply` 外层 flow）、`agent`（CS 节点 + 硬 gate）、`metis-core` / `metis-protocol`、`harness`、`rag`、`guard`、`channel`、`store`、`mocks` 等 |
| `apps/` | `server`（HTTP API）、`cli`、`web`、`widget`、`runtime`（依赖组装） |
| `evals/` | P0 套件、数据集、runner；CI 闸门同源 |
| `examples/` | 脱敏演示（`G-demo`）；复制到 `assets/` 使用 |
| `deploy/` | `docker-compose` |
| `docs/` | 用户文档与架构说明 |

**不入库：** `assets/`（本地业务线）、`config.local.yaml`、密钥、`evals/reports/`、`benchmark/`。  
**已迁出：** 第三方克隆、真实业务资产、内部工业评测与验收文档 → 见 [INTERNAL.md](./INTERNAL.md)。

## 架构要点（以代码为准）

- **主路径**：`packages/core/src/flow.ts` 的 `runReply` — intercept →（可选）translate → memory → **CS Agent 节点**（内层 metis 工具循环 + **硬 gate 重试**）→ finish。
- **不要**把 Answerability Gate 或独立 workflow DSL 写成主路径；外层是确定性 flow，内层是 Agent + 硬 gate。
- **证据**：`submit_reply` 须附带本轮工具返回的 evidence；harness 的 collector 负责校验，勿绕过。
- **`input_type`**：`0` 自动回复 · `1` 转人工 · `2` 转人工 + AI 建议（KB 证据）。
- 组配置：`assets/{groupId}/config.yaml` deep-merge 到全局配置，控制组件与 Agent 参数。

## CI 三闸门（勿削弱 P0）

`.github/workflows/ci.yml` 与本地 PR 前必跑：

```bash
pnpm typecheck
pnpm test
pnpm eval:p0 --deps mock --allow-known-failures
```

- **禁止**为通过测试而降低 P0 阈值或删除断言；`must_abstain`、`cross_kb_isolation` 等安全类套件不接受豁免。
- 没有 `eval-gate.yml`；评测闸门就在 `ci.yml` 的 Eval P0 gate 步骤。

## 文档入口

- 用户首页：[README.zh-CN.md](../../README.zh-CN.md)
- 文档索引：[README.md](./README.md)
- 贡献规范：[CONTRIBUTING.zh-CN.md](../../CONTRIBUTING.zh-CN.md)

改用户可见行为时，同步更新 `docs/`（见 docs/README.md 约定）。

## 改代码时的习惯

1. 契约先行：`packages/contracts` 的类型与 Zod schema。
2. 新行为要有测试：单元用 vitest；影响回复质量 / 安全则加 eval case。
3. Token 用量只记 provider 回报，不混本地估算。
4. 演示与 PR 勿提交真实 `assets/` 或密钥。

## 品牌 / 二进制资源（勿把 git 撑爆）

- README 优先用 **SVG**（`brand/logo.svg`）；光栅图仅在 GitHub 后台上传需要时保留。
- 新增 `brand/*.{png,jpg,webp}` 必须在 `git add` 前压到 **单文件 ≤ 20 KB**。
- **禁止**提交数 MB 的 AI 导出 PNG。若已推送：先临时放宽分支保护（或 admin bypass）再重写历史，**不要**为缩体积而删库重建。
- 详见 [`brand/README.md`](../../brand/README.md) 与英文 [AGENTS.md](../../AGENTS.md)。

## 分支保护（`main`）

已启用 classic branch protection：**禁止强推 / 删除**；合并须 PR 且 CI 检查 **`gate`** 通过（`strict`）；审批人数 0；`enforce_admins` 关闭以便维护者紧急直推。日常流程：功能分支 → PR → `gate` 绿 → 合并。详见英文 [AGENTS.md](../../AGENTS.md)。

## Issue / PR — 更新与关闭规范（维护者 + Agent）

对 `starcloud530/open-themis` 用 `gh` 操作。原则：**先评论，再关闭/合并**；禁止无说明关闭。

### 工作追踪：Issue 先行（优化与排期）

**后续所有事项——尤其优化、重构、文档/DX、CI 加固、Dependabot 跟进——一律先开 GitHub Issue 再写代码。** Issue 既是记录，也是排期/待办板。

- **先开再做**：`gh issue create` 写清问题、验收标准、大致优先级（`P0`/`P1`/`P2`），并打标签。
- **一事一 Issue**：可交付结果拆开，避免巨型 Issue。
- **PR 挂 Issue**：完整解决用 `Fixes #N`，部分用 `Refs #N`；有追踪的工作禁止无 Issue 的顺手直推。
- **解决后才关**：只有进 `main` 才能关；开了 PR ≠ 完成。
- **不做才 not planned**：重复 / 超范围 / 明确不做时才无交付关闭，并留言说明。
- **聊天约定要落 Issue**：对话里定下的优化，同一轮就开 Issue。

纯笔误级改动仅在用户明确说可跳过时例外；默认仍 Issue 先行。

### Issue

- **分诊**：打标签（`bug` / `enhancement` / `question` / `docs` / `dependencies`）；若暂缓则一句话确认，已知优先级写进评论。
- **更新**：开工或受阻时评论状态 + 下一步；用 `Fixes #N` / `Refs #N` 挂 PR。
- **完成关闭**：优先靠合并自动关；否则 `gh issue close N --comment` 并写明 PR/commit。
- **不计划关闭**：重复 / 超出范围 / 不做 / 过时 → `--reason "not planned"` + 原因与替代链接。
- **勿**仅因有 PR 就关 Issue；等修复进 `main`（或明确 not planned）。合并后同一轮维护内关掉已修复 Issue。

### PR

- **`gate` 红不合并**；需要改动时评论说明。
- **合并**：检查通过且基于最新 `main` → 优先 **squash** + 删分支；标题即最终提交说明。
- **不合并关闭**：废弃 / 方案错误 / 已被替代 → 评论原因后 `gh pr close`。
- **Dependabot**：仅 `gate` 绿且低风险时合并；major / 破 CI 的说明后关闭，勿无脑点合并。
- **合并自检**：范围与标题一致 · 无密钥/`assets/` · 用户可见变更已改文档 · 完整修复用 `Fixes #N`。

### 节奏

1. 合并后确认关联 Issue 已关，未关则补关并引用。
2. **> 30 天**无作者活动且无维护承诺：评论一次后按 not planned / 关 PR（有 `keep-open` 除外）。
3. 安全报告走 [SECURITY.md](../../SECURITY.md)，修复前勿在公开区展开利用细节。
4. 即便 admin 直推 `main`，同一轮也要处理相关 Issue；非琐碎改动仍优先走 PR。

完整表格与命令见英文 [AGENTS.md](../../AGENTS.md)。
