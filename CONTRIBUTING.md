# 贡献指南（Contributing）

感谢关注并参与改进 **Lowb.cc**！本仓库开放的是 Lowb.cc 的公开前端界面、演示数据层与 `lowb` 采购 CLI 分发文件，后端采集与清洗管线由线上主站独立维护。

## 欢迎的贡献方向

- 前端 UI / 交互优化与移动端响应式体验改进；
- 筛选、排序、图表展示与可访问性（a11y）修复；
- `lowb` CLI 使用文档、Agent Skill 提示词与公开文档完善；
- 渠道/小店/API 中转站/货源供应商收录线索（建议直接通过线上主站 [lowb.cc](https://lowb.cc) 顶部“提交收录”按钮提交，处理更快）；
- Bug 报告与产品体验建议。

## 本地开发

```bash
npm install
npm run dev
```

默认以**本地演示模式（内置示例数据）**运行在 `http://localhost:5185`。
如需切换至主站只读公开接口或自建兼容后端进行联调，请参考 [配置说明](./public-docs/configuration.md)。

提交 PR 前请务必运行：

```bash
npm run typecheck
npm run build
```

## Pull Request 规范

1. 从 `main` 分支拉取特性分支，一个 PR 聚焦解决一个问题；
2. 修改 UI 或交互时，请在 PR 说明中附带桌面端/移动端截图；
3. 保持代码简洁与可维护，避免引入非必要的重型依赖；
4. 不要在 PR 中修改 `LICENSE`、`DATA_LICENSE.md`、`TRADEMARKS.md` 或硬编码私有密钥；
5. 提交贡献即表示你同意你的贡献按本仓库当前 [LICENSE](./LICENSE) 发布，并授权 Lowb.cc 官方服务使用与运营。

## 授权与合规边界

阅读、Fork 或二次开发前，请务必查阅 [LICENSE](./LICENSE)、[DATA_LICENSE.md](./DATA_LICENSE.md) 与 [TRADEMARKS.md](./TRADEMARKS.md)。本仓库不接受任何绕过验证码、登录墙、WAF 或侵犯第三方隐私的采集代码。
