# Lowb CLI 与 AI Agent 接入指南

Lowb.cc 提供开箱即用的单文件零依赖 CLI（源码产物位于 [public/cli/lowb.mjs](../public/cli/lowb.mjs)，在线介绍页：[https://lowb.cc/cli](https://lowb.cc/cli)），支持直接供人类终端或 AI 编程 Agent 调用。

## 安装方式

要求：`Node.js >= 18` 或 `Bun`（Windows 建议在 WSL 下运行），安装过程自动校验 SHA-256。

```bash
# 一键安装并自动写入 Claude Code Skill
curl -fsSL https://lowb.cc/cli/install.sh | sh -s -- --agent claude

# 同时支持 Codex / OpenCode / Cursor / 全部已装 Agent
curl -fsSL https://lowb.cc/cli/install.sh | sh -s -- --agent codex
curl -fsSL https://lowb.cc/cli/install.sh | sh -s -- --agent opencode
curl -fsSL https://lowb.cc/cli/install.sh | sh -s -- --agent cursor
curl -fsSL https://lowb.cc/cli/install.sh | sh -s -- --agent all

# 仅安装 ~/.local/bin/lowb，不改动任何 Agent 配置
curl -fsSL https://lowb.cc/cli/install.sh | sh
```

## 标准四步采购比价工作流

完整的 Agent 采购方法论见 [public/cli/SKILL.md](../public/cli/SKILL.md)：

1. **查品类行情基线**：确认标准分类代码与合理价格区间（最低价、质保最低价、P25、中位价）
   ```bash
   lowb catalog --q "claude" --stock in_stock --format md
   lowb trend claude_pro --days 30 --format md
   ```
2. **组合硬条件筛选候选**：按有货、质保与排除词（过滤拼车/共享/日抛）快速收敛
   ```bash
   lowb products search --q "claude pro" --exclude "拼车 共享 日抛" --warranty --stock in_stock --sort in_stock_price_asc --limit 10 --format md
   ```
3. **一次并发完成深度避坑背调**：同时聚合多候选的 30 天调价历史、店铺保证金、近 30 天销量与负面评价，自动标出 `raise_then_drop`（先涨后降）等风险标记
   ```bash
   lowb compare <id1> <id2> <id3> --days 30 --format md
   ```
4. **按需查询小店、API 中转站、供应商与降价异动**：
   ```bash
   lowb shops list --sort sales_7d --format md
   lowb relays list --online-only --sort latency_asc --format md
   lowb suppliers list --q openai --format md
   lowb changes --kind price_drop --limit 15 --format md
   ```

## 输出与安全设计

- 默认输出紧凑 JSON（`--format json`），内置 **16KB 体积护栏**避免撑爆 LLM 上下文；人类阅读加 `--format md`；
- 公开查询完全免 API Key；如需指向自建兼容 API，可通过 `--base-url <url>` 或 `LOWB_API_URL` 覆盖；
- 卸载无残留：`lowb setup claude --remove && rm -f ~/.local/bin/lowb`。
