import { useEffect, useMemo, useState } from 'react'
import {
  SITE_NAME,
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  usePageSeo,
} from '../lib/seo'
import './cli.css'

type AgentChoice = 'claude' | 'codex' | 'opencode' | 'cursor' | 'all' | 'none'

interface CliManifest {
  name: string
  version: string
  file: string
  sha256: string
  size_bytes: number
  commands_count: number
  runtime: string
  updated_at: string
}

const AGENT_OPTIONS: {
  id: AgentChoice
  label: string
  writes: string
}[] = [
  {
    id: 'claude',
    label: 'Claude Code',
    writes: '写入 ~/.claude/skills/lowb-procurement/SKILL.md 与 ~/.claude/CLAUDE.md 受控区块',
  },
  {
    id: 'codex',
    label: 'Codex',
    writes: '写入 ~/.codex/skills/lowb-procurement/SKILL.md 与 ~/.codex/AGENTS.md 受控区块',
  },
  {
    id: 'opencode',
    label: 'OpenCode / 通用 Agents',
    writes: '写入通用路径 ~/.agents/skills/lowb-procurement/SKILL.md（兼容 Antigravity / OpenClaw）',
  },
  {
    id: 'cursor',
    label: 'Cursor',
    writes: '写入 ~/.cursor/skills/lowb-procurement/SKILL.md',
  },
  {
    id: 'all',
    label: '全部已装 Agent',
    writes: '自动检测本机已存在的 Agent 目录批量写入采购 Skill 与指令',
  },
  {
    id: 'none',
    label: '仅安装 CLI',
    writes: '仅安装 ~/.local/bin/lowb，不改动任何 Agent 配置（之后可随时执行 lowb setup <agent>）',
  },
]

const EXAMPLE_GROUPS: { title: string; desc: string; cmd: string }[] = [
  {
    title: '1. 查行情基线与标准分类',
    desc: '先拿到标准分类代码与最低价 / 质保最低价 / P25 / 中位价区间。',
    cmd: 'lowb catalog --q "chatgpt" --stock in_stock --format md',
  },
  {
    title: '2. 按质保与有货筛选比价',
    desc: '排除拼车与短效低价引流，按有货低价优先排序输出前 10 条。',
    cmd: 'lowb products search --q "chatgpt plus" --exclude "拼车 共享" --warranty --stock in_stock --sort in_stock_price_asc --limit 10 --format md',
  },
  {
    title: '3. 并发横向对比与避坑背调',
    desc: '一次聚合多候选的价格轨迹（识别先涨后降）、店铺保证金、近30日销量与差评。',
    cmd: 'lowb compare <product_id_1> <product_id_2> <product_id_3> --days 30 --format md',
  },
  {
    title: '4. 小店榜 / 中转站 / 供应商 / 降价异动',
    desc: '覆盖全站采购行情实体与实时降价捡漏流。',
    cmd: 'lowb changes --kind price_drop --limit 15 --format md',
  },
]

const COMMAND_ROWS: { cmd: string; summary: string }[] = [
  { cmd: 'lowb overview', summary: '市场盘面总览（在售商品、小店、中转站在线数、24h 异动与同步时间）' },
  { cmd: 'lowb catalog', summary: '平台与标准分类行情目录（最低价、质保最低价、P25、中位数与最优报价）' },
  { cmd: 'lowb categories', summary: '查询标准分类代码词典（支持 --q / --group 本地过滤）' },
  { cmd: 'lowb trend <code>', summary: '查看指定分类近 N 天价格走势与在售供给变化' },
  { cmd: 'lowb products search', summary: '多维检索与比价（支持关键词、排除词、质保、交付方式、价格区间、库存）' },
  { cmd: 'lowb products get <id>', summary: '单品完整详情、价格/库存变更历史与买家评价' },
  { cmd: 'lowb compare <id1> <id2>...', summary: '并发横向对比 2~5 个商品的价格信号、店铺保证金/销量与风险标签' },
  { cmd: 'lowb shops list / get', summary: '按销量/在库率筛选小店榜，或背调单个店铺履历与在售商品' },
  { cmd: 'lowb relays list / get', summary: '查询在线 API 中转站延迟、开放注册状态与 30 天心跳可用率' },
  { cmd: 'lowb suppliers list / get', summary: '查询货源供应商与公开联系渠道及 30 天提及热度' },
  { cmd: 'lowb changes', summary: '追踪实时降价、涨价、补货与上新异动' },
  { cmd: 'lowb setup <agent>', summary: '幂等接入或 --remove 无损移除 Claude Code / Codex / OpenCode / Cursor' },
]

function detectDefaultOrigin(): string {
  if (typeof window !== 'undefined' && window.location.origin.startsWith('http')) {
    const host = window.location.hostname
    if (host !== 'localhost' && host !== '127.0.0.1') {
      return window.location.origin
    }
  }
  return 'https://lowb.cc'
}

export function CliPage() {
  const [agent, setAgent] = useState<AgentChoice>('claude')
  const [customBase, setCustomBase] = useState('')
  const [manifest, setManifest] = useState<CliManifest | null>(null)
  const [copiedKey, setCopiedKey] = useState('')

  useEffect(() => {
    fetch('/cli/manifest.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: CliManifest | null) => {
        if (data && data.version) setManifest(data)
      })
      .catch(() => undefined)
  }, [])

  const defaultOrigin = useMemo(() => detectDefaultOrigin(), [])
  const activeBase = (customBase.trim() || defaultOrigin).replace(/\/+$/, '')

  const installCommand = useMemo(() => {
    const flags: string[] = []
    if (agent !== 'none') flags.push(`--agent ${agent}`)
    if (customBase.trim()) flags.push(`--base ${activeBase}`)
    const basePart = `curl -fsSL ${activeBase}/cli/install.sh | sh`
    if (flags.length === 0) return basePart
    return `${basePart} -s -- \\\n  ${flags.join(' ')}`
  }, [agent, activeBase, customBase])

  const selectedOption = AGENT_OPTIONS.find((x) => x.id === agent) || AGENT_OPTIONS[0]!

  const cliSeo = useMemo(
    () => ({
      title: `Lowb 采购 CLI · 一键接入 Claude Code / Codex / OpenCode / Cursor · ${SITE_NAME}`,
      description:
        '单文件零依赖 Lowb CLI（自动校验 SHA-256，公开查询免 Key），让 Claude Code、Codex、OpenCode、Cursor 等 AI Agent 直接查询实时报价、90 天调价历史、小店信誉与 API 中转站。',
      canonicalPath: '/cli',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'SoftwareApplication',
          name: 'Lowb CLI',
          applicationCategory: 'DeveloperApplication',
          operatingSystem: 'macOS, Linux',
          url: buildCanonicalUrl('/cli'),
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'CNY' },
        },
        buildBreadcrumbJsonLd([
          { name: '首页', path: '/' },
          { name: 'CLI 接入', path: '/cli' },
        ]),
      ],
    }),
    [],
  )
  usePageSeo(cliSeo)

  const copyText = (key: string, text: string) => {
    if (!navigator.clipboard) return
    navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key)
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? '' : prev))
      }, 1800)
    }).catch(() => undefined)
  }

  return (
    <div className="cli-page">
      <section className="panel cli-hero">
        <div className="cli-hero-head">
          <div>
            <h1 className="cli-hero-title">Lowb 采购 CLI · 一键接入 AI Agent</h1>
            <p className="cli-hero-desc">
              单文件零依赖 CLI（自动校验 SHA-256），让 Claude Code、Codex、OpenCode、Cursor 等 AI Agent
              直接查询 Lowb 实时报价、价格历史、小店信誉、API 中转站与货源供应商。
            </p>
          </div>
          <div className="cli-meta-badges mono">
            <span className="cli-badge is-ok">公开查询免 Key</span>
            {manifest && (
              <>
                <span className="cli-badge">v{manifest.version}</span>
                <span className="cli-badge">{(manifest.size_bytes / 1024).toFixed(1)} KB</span>
              </>
            )}
            <span className="cli-badge">Node.js ≥ 18 / Bun</span>
          </div>
        </div>

        <div className="cli-agent-picker">
          <div className="cli-picker-label">1. 选择要接入的 AI Agent</div>
          <div className="cli-agent-pills" role="radiogroup" aria-label="选择目标 AI Agent">
            {AGENT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={agent === opt.id}
                className={`cli-agent-pill ${agent === opt.id ? 'is-active' : ''}`}
                onClick={() => setAgent(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="cli-picker-label" style={{ marginBottom: 8 }}>
            2. 在终端运行一键安装命令
          </div>
          <div className="cli-code-box">
            <pre>{installCommand}</pre>
            <button
              type="button"
              className={`cli-copy-btn ${copiedKey === 'install' ? 'is-copied' : ''}`}
              onClick={() => copyText('install', installCommand)}
            >
              {copiedKey === 'install' ? '已复制' : '复制命令'}
            </button>
          </div>
        </div>

        <div className="cli-hint-row">
          <span>说明：{selectedOption.writes}。</span>
          <div className="cli-hint-links">
            <a href="/cli/install.sh" target="_blank" rel="noreferrer">查看 install.sh</a>
            <a href="/cli/SKILL.md" target="_blank" rel="noreferrer">查看 SKILL.md</a>
            <a href="/cli/lowb.mjs.sha256" target="_blank" rel="noreferrer">SHA-256 校验和</a>
          </div>
        </div>

        <div className="cli-advanced">
          <label htmlFor="cli-base-input">可选自定义站点（自建 / 内网镜像）：</label>
          <input
            id="cli-base-input"
            type="url"
            placeholder={defaultOrigin}
            value={customBase}
            onChange={(e) => setCustomBase(e.target.value)}
          />
          {manifest && (
            <span className="cli-sha-line" title={manifest.sha256}>
              SHA-256: {manifest.sha256.slice(0, 16)}…
            </span>
          )}
        </div>
      </section>

      <section className="panel">
        <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>常用采购查询示例</h2>
        <div className="cli-grid">
          {EXAMPLE_GROUPS.map((ex, idx) => {
            const key = `ex-${idx}`
            return (
              <div className="cli-example-card" key={ex.title}>
                <div className="cli-example-head">
                  <strong>{ex.title}</strong>
                  <button
                    type="button"
                    className="cli-mini-copy"
                    onClick={() => copyText(key, ex.cmd)}
                  >
                    {copiedKey === key ? '已复制' : '复制'}
                  </button>
                </div>
                <p className="cli-example-desc">{ex.desc}</p>
                <pre className="cli-example-cmd">{ex.cmd}</pre>
              </div>
            )
          })}
        </div>
      </section>

      <section className="panel">
        <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>命令速查与维护</h2>
        <div className="cli-table-wrap">
          <table className="cli-cmd-table">
            <thead>
              <tr>
                <th>命令</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              {COMMAND_ROWS.map((row) => (
                <tr key={row.cmd}>
                  <td><code>{row.cmd}</code></td>
                  <td>{row.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted cli-uninstall-note">
          升级：重新运行上方安装命令即可覆盖升级。卸载：执行{' '}
          <code>lowb setup {agent === 'none' ? 'claude' : agent} --remove && rm -f ~/.local/bin/lowb</code>{' '}
          可无损清理 Skill、受控指令块与可执行文件。
        </p>
      </section>
    </div>
  )
}
