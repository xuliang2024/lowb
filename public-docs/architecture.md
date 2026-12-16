# 项目架构与前后端边界

Lowb.cc 线上采用严格的前后端与公私隔离架构，本开源仓库对应其中的**公开前端门户（Portal）与采购 CLI 分发层**。

## 模块划分

| 模块 | 线上入口 | 说明 |
| --- | --- | --- |
| 商品目录与比价 | `/`、`/platforms/:key`、`/categories/:code`、`/products/:id` | 9 大平台、75 个标准品类，支持多维筛选、90 天调价曲线与用户评价 |
| 价格异动雷达 | `/changes` | 实时展示降价、补货、上新、涨价与售罄事件流 |
| 自助小店榜 | `/shops`、`/shops/:id` | 小店销量排行、在售目录、保证金与近 30 天走势 |
| API 中转站监测 | `/relays`、`/relays/:id` | 中转站在线状态、延迟、底层系统（New API / Sub2API 等）与 30 天心跳条 |
| 货源供应商目录 | `/suppliers`、`/suppliers/:id` | 公开货源渠道分类检索与 30 天报价活跃趋势 |
| CLI 与 Agent 接入 | `/cli`、`/cli/*` | 单文件零依赖 `lowb` CLI 与 `SKILL.md` 静态托管与一键安装引导 |
| 用户收藏与账号 | `/login`、`/me`、`/me/favorites` | 线上主站支持跨设备收藏商品、小店、中转站与供应商 |

## 数据流与开源边界

```text
[私有后端 - 线上主站独立维护]
  公开渠道采集 / 定时探测 / 标准化清洗 / 审核入库
          │
          ▼  严格限定只读公开面
  https://lowb.cc/api/v1/public/*  +  /llms.txt  +  /sitemap.xml
          │
          ├──▶ [本开源仓库] React 18 + TypeScript + Vite SPA
          │      ├── 默认模式：src/demo/ 零侵入演示拦截器（免后端开箱即用）
          │      └── 联调模式：VITE_DATA_MODE=api 走 Vite Proxy 连接兼容 API
          │
          └──▶ [本开源仓库] public/cli/lowb.mjs + SKILL.md
                 └── Claude Code / Codex / OpenCode / Cursor 零依赖终端调用
```

## 前端技术栈

- **框架**：React 18 + React Router 6 + TypeScript 5.6
- **构建**：Vite 5.4（极简依赖，生产运行零第三方 UI 库负担）
- **图表**：原生轻量 SVG 图表（`src/components/Charts.tsx`），涵盖 7 日趋势 Sparkline、90 天价格折线图、30 天销量柱图与 30 天中转站心跳条
- **SEO / GEO**：动态 Canonical / OG / JSON-LD 注入（`src/lib/seo.ts`），主站 Nginx 配合爬虫语义直出与 `llms.txt`
