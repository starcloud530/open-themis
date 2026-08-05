[English](../../changelog-notes.md) | **简体中文**

# 版本与目录名说明

## 仓库目录 `themis/` vs 产品版本 v1.1 vs package `0.1.0`

| 名称 | 含义 |
|------|------|
| **工作目录 `themis/`** | 品牌仓库根目录（原里程碑目录名 `v1.1` 已更名为品牌名） |
| **产品版本 v1.1** | 本代开源发布线：评测闸门、Agent + 硬 gate、evals 一等公民 |
| **npm `version: 0.1.0`** | 当前 monorepo 包版本，见根 `package.json`（首次对外 artifact 可再对齐） |
| **Docker 镜像 tag** | 计划跟随正式发布版本，Compose 中暂为 `TODO-org/themis:latest` 占位 |

目录名表达品牌；`v1.1` 表达产品代际；semver 表达可发布 artifact。

## 与历史 v0.0 的关系

- v0.0 Go 服务路径 `POST /api/v1/customer_service/responses` 在 `@themis/server` 中**兼容保留**
- 新接入推荐 `POST /api/v1/reply` 与 Themis 字段名
- 详见 [api/reply.md](./api/reply.md)

## 研究材料迁出

内部研究、飞书导出、metis 草稿与业务评测原稿已迁至**公开仓外的私有归档**（不随远程分发）。

公开仓索引：[INTERNAL.md](./INTERNAL.md)。

## 发版签字

开源仓发版 P0 以 `pnpm eval:p0`（及 CI 三闸门）为准。内部验收文档已迁出，见 [INTERNAL.md](./INTERNAL.md)。
