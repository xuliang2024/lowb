# 公开 API 只读契约

本前端工程仅调用 `/api/v1/public/*` 下的公开接口，所有请求签名与完整 TypeScript 类型定义均位于 [src/api.ts](../src/api.ts)。

如需为个人本地研究构建兼容 Mock 服务或自建后端，以下为核心只读端点概览：

## 核心只读端点

| 方法与路径 | 用途 | 对应 TypeScript 类型 |
| --- | --- | --- |
| `GET /api/v1/public/overview` | 顶部市场盘面概览与模块开关 | `PublicOverview` |
| `GET /api/v1/public/catalog` | 9 大平台汇总 + 标准分类目录（含 7 日迷你趋势与最低价渠道） | `PublicCatalogResp` |
| `GET /api/v1/public/categories` | 标准分类词典列表 | `PublicCategory[]` |
| `GET /api/v1/public/categories/:code/trend?days=30` | 指定分类近 N 天价格走势（最低价/P25/中位价） | `CategoryTrendPoint[]` |
| `GET /api/v1/public/facets` | 当前平台/分类下的交付方式与属性标签聚合计数 | `PublicFacetsResp` |
| `GET /api/v1/public/products` | 商品多维检索（`q` / `exclude_q` / `platform` / `category` / `delivery` / `tag` / `warranty` / `min_price` / `max_price` / `stock` / `shop_id` / `sort` / `page`） | `Paged<PublicProduct>` |
| `GET /api/v1/public/products/:id?days=90` | 单品完整档案、90 天调价与库存历史、关联店铺与评论 | `ProductDetailResp` |
| `GET /api/v1/public/products/:id/comments` | 单品买家评价分页列表 | `Paged<PublicProductComment>` |
| `GET /api/v1/public/changes` | 实时价格与库存异动流（`kind`: `all` / `price_drop` / `restock` / `first_seen` / `price_up` / `out_of_stock`） | `PublicChangeEvent[]` |
| `GET /api/v1/public/shops` | 自助小店榜分页与排序（`recent` / `sales_7d` / `sales_today` / `total_sales` / `products`） | `Paged<PublicShop>` |
| `GET /api/v1/public/shops/:id?days=30` | 单店档案、30 天销量/供给趋势与在售商品列表 | `PublicShopDetail` |
| `GET /api/v1/public/relays` | API 中转站列表、分类聚合与系统聚合（`online_only` / `category` / `system` / `sort`） | `PublicRelaysResp` |
| `GET /api/v1/public/relays/:id?days=30` | 单个中转站详情与 30 天心跳探测序列 | `PublicRelay` |
| `GET /api/v1/public/suppliers` | 货源供应商目录分页检索 | `Paged<PublicSupplier>` |
| `GET /api/v1/public/suppliers/:id?days=30` | 供应商公开档案与 30 天报价活跃度趋势 | `PublicSupplierDetail` |

## 合理使用说明

线上主站公开接口（`https://lowb.cc/api/v1/public/*`）面向官方网页与 `lowb` CLI 提供合理频率的只读访问；请勿高并发爬虫抓库、全量镜像或将其反代用于第三方公开服务，详见 [DATA_LICENSE.md](../DATA_LICENSE.md)。
