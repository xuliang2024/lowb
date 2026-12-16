# Lowb.cc 公开文档

本目录仅收录面向开源社区与开发者的公开说明文档。私有后端服务、采集调度器、分类清洗管线、后台管理系统及内部运营复盘不随本仓库发布。

## 文档目录

| 文档 | 说明 |
| --- | --- |
| [项目架构](./architecture.md) | 公开前端、公开 API 边界与 CLI / GEO 协作关系 |
| [配置说明](./configuration.md) | 本地演示模式（`demo`）与接口联调模式（`api`）配置指南 |
| [公开 API 契约](./public-api-contract.md) | 前端依赖的 `/api/v1/public/*` 只读数据结构与端点速查 |
| [数据策略](./data-policy.md) | 有货最低价、质保最低价、90 天异动与 30 天心跳口径说明 |
| [CLI 与 Agent 接入](./cli-and-agent.md) | 单文件 `lowb` CLI 安装、常用命令与 AI Agent 采购 Skill 指南 |
