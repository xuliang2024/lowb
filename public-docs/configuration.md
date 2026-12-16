# 本地配置与双模式说明

本仓库不含后端代码，提供**演示模式（默认）**与**API 联调模式**两种运行方式。

## 模式一：本地演示模式（默认，推荐快速预览）

无需创建 `.env.local`，直接运行：

```bash
npm install
npm run dev
```

特点：
- 自动加载 `src/demo/` 中的轻量演示拦截器与示例数据；
- 首页目录、筛选、排序、单品 90 天走势、价格异动、小店榜、API 中转站、货源供应商、CLI 页全部可交互；
- 写操作（登录、收藏、评价、提交收录）返回只读提示，不会产生控制台网络错误；
- 顶部展示演示提示条，方便一键跳转官方主站 [https://lowb.cc](https://lowb.cc) 查看实时数据。

## 模式二：对接公开只读 API 或自建兼容后端

1. 复制环境变量模板：

```bash
cp .env.example .env.local
```

2. 编辑 `.env.local`：

```dotenv
VITE_DATA_MODE=api
VITE_API_TARGET=https://lowb.cc
```

> 说明：
> - 当 `VITE_DATA_MODE=api` 时，`src/demo/fetchInterceptor.ts` 与 `DemoBanner` 完全不会激活，请求按原生方式发往 `/api/v1/public/*`，再由 `vite.config.ts` 的代理转发至 `VITE_API_TARGET`。
> - 如需对接你自建的兼容 API（需满足 [公开 API 契约](./public-api-contract.md)），只需把 `VITE_API_TARGET` 改为你的本地或内网服务地址（例如 `http://127.0.0.1:8080`）。
> - 请勿将主站 `https://lowb.cc` 作为第三方公开站点的后端反代使用，详见 [LICENSE](../LICENSE) 与 [DATA_LICENSE.md](../DATA_LICENSE.md)。

## 环境变量列表

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `VITE_DATA_MODE` | `demo` | `demo` 启用内置演示数据；`api` 关闭演示拦截器并走真实 API 请求 |
| `VITE_API_TARGET` | `https://lowb.cc` | Vite 开发服务器反代 `/api/v1/public/*`、`/llms.txt` 等路径的目标源站 |
