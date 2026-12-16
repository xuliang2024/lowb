# 安全策略（Security Policy）

## 维护范围

当前仅维护 `main` 分支，涵盖 Lowb.cc 开源前端代码与公开分发的 `lowb` CLI / Skill 脚本。

## 报告安全问题

如果你在前端页面、公开 API 交互、CLI 脚本或线上站点 `https://lowb.cc` 发现潜在安全漏洞，请**不要**在公开 Issue 中披露漏洞细节、利用步骤、凭据或隐私信息。

推荐报告方式：

1. 通过本仓库的 **GitHub Security Advisories（私密漏洞报告）** 提交；
2. 若暂无法使用，请先创建一个不包含敏感细节的简短 Issue，注明“存在安全问题需要私下同步”。

## 敏感信息提交红线

提交 Issue 或 Pull Request 时，请确认不包含：

- 任何 `.env` / `.env.local` 文件；
- API Key、访问令牌、Cookie 或个人账号密码；
- 未公开的个人联系方式或私人聊天记录；
- 任何用于绕过验证码、登录墙、WAF 或风控机制的代码。
