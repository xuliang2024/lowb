import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { formatTime, publicApi } from '../api'
import type { PublicRelay, PublicRelayCategory, PublicRelaySystem } from '../api'
import { EntityBarChart, RelayHeartbeatStrip } from '../components/Charts'
import { FavoriteButton } from '../components/FavoriteButton'
import { SelectMenu } from '../components/SelectMenu'
import type { SelectOption } from '../components/SelectMenu'
import { useSubmitModal } from '../components/SubmitModal'
import {
  SITE_NAME,
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  usePageSeo,
} from '../lib/seo'
import './catalog.css'
import './relays.css'

const RELAY_SORT_OPTIONS: readonly SelectOption[] = [
  { value: 'default', label: '综合推荐' },
  { value: 'latency_asc', label: '响应最快优先' },
  { value: 'uptime_desc', label: '30 天可用率最高' },
  { value: 'recent', label: '最近活跃' },
]

const RELAY_PAGE_SIZE_OPTIONS: readonly SelectOption[] = [
  { value: '24', label: '24 条 / 页' },
  { value: '48', label: '48 条 / 页' },
]

const DEFAULT_CATEGORIES: PublicRelayCategory[] = [
  { key: 'reliable', name: '高可用推荐', short_name: '高可用推荐', description: '当前在线且近 30 天探测可用率 ≥ 99% 的稳定中转站', count: 0 },
  { key: 'open_reg', name: '开放注册', short_name: '开放注册', description: '已探测开启自助注册或标注免邀请开放注册的中转站', count: 0 },
  { key: 'fast', name: '极速低延迟', short_name: '极速低延迟', description: '当前在线且实测响应延迟低于 300ms 的中转站', count: 0 },
  { key: 'free', name: '免费 / 公益试用', short_name: '免费 / 公益', description: '标注免费额度、公益站或提供免费试用的中转站', count: 0 },
  { key: 'tg_support', name: '有 TG 客服', short_name: '有 TG 客服', description: '附带 Telegram 客服、群组或售后支持渠道的中转站', count: 0 },
  { key: 'offline', name: '异常 / 离线', short_name: '异常 / 离线', description: '当前探测不可达或响应异常的中转站，供排查与避坑参考', count: 0 },
]

const DEFAULT_SYSTEMS: PublicRelaySystem[] = [
  { key: 'new_api', name: 'New API / One API', short_name: 'New API', description: '采用 New API / One API 生态面板', count: 0 },
  { key: 'sub2api', name: 'Sub2API 网关', short_name: 'Sub2API', description: '采用 Sub2API / AI API Gateway 架构', count: 0 },
  { key: 'other', name: '其他 / 自研系统', short_name: '其他系统', description: '自研面板或定制聚合网关', count: 0 },
]

const RELAY_TAG_LABELS: Record<string, { label: string; tone?: 'green' | 'amber' | 'red' | 'sky' | 'muted' }> = {
  free_trial: { label: '免费 / 试用', tone: 'amber' },
  multi_model: { label: '多模型', tone: 'sky' },
  telegram_support: { label: 'TG 客服', tone: 'muted' },
  wechat_support: { label: '微信客服', tone: 'muted' },
  paid_service: { label: '付费服务', tone: 'muted' },
  subscription: { label: '订阅制', tone: 'muted' },
  wholesale: { label: '批发 / 源头', tone: 'muted' },
  retail: { label: '零售', tone: 'muted' },
  account_goods: { label: '含账号商品', tone: 'muted' },
  crypto_payment: { label: '加密支付', tone: 'muted' },
  card_payment: { label: '银行卡支付', tone: 'muted' },
  complaint_mentioned: { label: '有投诉记录', tone: 'red' },
}

const HIDDEN_RAW_TAGS = new Set(['api_service', 'recently_active', 'open_registration'])

const CATEGORY_ICON_PATHS: Record<string, string> = {
  all: 'M3 4h18v6H3z M3 14h18v6H3z M7 7h1 M7 17h1',
  reliable: 'm12 2 8 3.5V11c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5.5z M8.5 12l2.3 2.3L15.5 9.5',
  open_reg: 'M15 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M19 8v6 M16 11h6',
  fast: 'M13 2 3 14h7l-1 8 10-12h-7z',
  free: 'M20 12v10H4V12 M2 7h20v5H2z M12 22V7 M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z',
  tg_support: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z M8 9h8 M8 13h5',
  offline: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z M12 9v4 M12 17h.01',
}

function RelayCategoryIcon({ id }: { id: string }) {
  return (
    <span className="platform-icon relay-cat-icon" data-relay-cat={id} aria-hidden="true">
      <svg className="line-icon" width="19" height="19" viewBox="0 0 24 24">
        <path d={CATEGORY_ICON_PATHS[id] ?? CATEGORY_ICON_PATHS.all} />
      </svg>
    </span>
  )
}

function systemPillClass(sys?: string): string {
  if (sys === 'new_api') return 'pill sky'
  if (sys === 'sub2api') return 'pill indigo'
  return 'pill muted'
}

function visibleRelayTags(relay: PublicRelay): { key: string; label: string; tone: string }[] {
  const out: { key: string; label: string; tone: string }[] = []
  for (const raw of relay.tags) {
    if (HIDDEN_RAW_TAGS.has(raw)) continue
    const meta = RELAY_TAG_LABELS[raw]
    if (meta) {
      out.push({ key: raw, label: meta.label, tone: meta.tone ?? 'muted' })
    }
  }
  return out
}

function buildPageNumbers(current: number, totalPages: number): (number | 'ellipsis')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }
  const pages = new Set<number>([1, totalPages, current])
  for (const offset of [-1, 1]) {
    const p = current + offset
    if (p > 1 && p < totalPages) pages.add(p)
  }
  if (current <= 3) {
    pages.add(2)
    pages.add(3)
    pages.add(4)
  } else if (current >= totalPages - 2) {
    pages.add(totalPages - 3)
    pages.add(totalPages - 2)
    pages.add(totalPages - 1)
  }
  const sorted = Array.from(pages).sort((a, b) => a - b)
  const result: (number | 'ellipsis')[] = []
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      result.push('ellipsis')
    }
    result.push(sorted[i])
  }
  return result
}

function RelayCategoryNav({
  categories,
  totalAll,
  active,
  onSelect,
}: {
  categories: PublicRelayCategory[]
  totalAll: number | null
  active: string
  onSelect: (key: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const bar = listRef.current
    const selected = bar?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!bar || !selected || expanded) return
    const observer = new ResizeObserver(() => {
      if (bar.scrollWidth > bar.clientWidth) {
        bar.scrollLeft = selected.offsetLeft - (bar.clientWidth - selected.offsetWidth) / 2
      }
    })
    observer.observe(bar)
    return () => observer.disconnect()
  }, [active, expanded, categories])

  const options: { key: string; short_name: string; description: string; count: number | null }[] = [
    {
      key: '',
      short_name: '全部中转站',
      description: '查看全部已收录的公开 API 中转站',
      count: totalAll,
    },
    ...categories.map((c) => ({
      key: c.key,
      short_name: c.short_name,
      description: c.description,
      count: c.count,
    })),
  ]

  return (
    <nav className="platform-nav" aria-label="中转站分类浏览">
      <h2>分类浏览</h2>
      <div className={`platform-bar${expanded ? ' expanded' : ''}`} id="relay-categories" ref={listRef}>
        {options.map((opt) => {
          const isActive = active === opt.key
          return (
            <button
              key={opt.key || 'all'}
              type="button"
              className="platform-tab"
              aria-current={isActive ? 'page' : undefined}
              title={opt.description}
              onClick={() => {
                setExpanded(false)
                onSelect(opt.key)
              }}
            >
              <RelayCategoryIcon id={opt.key || 'all'} />
              <span>{opt.short_name}</span>
              <span className="platform-count mono">{opt.count !== null ? opt.count : '—'}</span>
            </button>
          )
        })}
      </div>
      <button
        className="expand-platforms"
        type="button"
        aria-label={expanded ? '收起分类列表' : '展开分类列表'}
        aria-controls="relay-categories"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
      >
        <svg className="line-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
    </nav>
  )
}

export function RelaysPage() {
  const { openSubmitModal } = useSubmitModal()
  const [searchParams, setSearchParams] = useSearchParams()
  const layoutRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)

  const category = (searchParams.get('category') || '').toLowerCase()
  const system = (searchParams.get('system') || '').toLowerCase()
  const q = searchParams.get('q') || ''
  const sort = searchParams.get('sort') || 'default'
  const onlineOnly = category === 'offline' ? false : searchParams.get('online') === '1'
  const page = Math.max(Number(searchParams.get('page') || '1') || 1, 1)
  const rawPageSize = Number(searchParams.get('page_size') || '24')
  const pageSize = rawPageSize === 48 ? 48 : 24

  const [searchInput, setSearchInput] = useState(q)
  const [items, setItems] = useState<PublicRelay[]>([])
  const [total, setTotal] = useState(0)
  const [totalAll, setTotalAll] = useState<number | null>(null)
  const [totalPages, setTotalPages] = useState(1)
  const [categories, setCategories] = useState<PublicRelayCategory[]>(DEFAULT_CATEGORIES)
  const [systems, setSystems] = useState<PublicRelaySystem[]>(DEFAULT_SYSTEMS)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    setSearchInput(q)
  }, [q])

  useEffect(() => {
    let current = true
    setLoading(true)
    setFailed(false)
    publicApi
      .relays({
        q,
        category,
        system,
        sort,
        online_only: onlineOnly,
        page,
        page_size: pageSize,
      })
      .then((res) => {
        if (!current) return
        setItems(res.items)
        setTotal(res.total)
        setTotalPages(res.total_pages)
        if (typeof res.total_all === 'number') setTotalAll(res.total_all)
        if (res.categories && res.categories.length > 0) setCategories(res.categories)
        if (res.systems && res.systems.length > 0) setSystems(res.systems)
        if (page > res.total_pages && res.total_pages >= 1) {
          setSearchParams(
            (prev) => {
              const next = new URLSearchParams(prev)
              if (res.total_pages <= 1) next.delete('page')
              else next.set('page', String(res.total_pages))
              return next
            },
            { replace: true },
          )
        }
      })
      .catch(() => {
        if (!current) return
        setFailed(true)
        setItems([])
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [q, category, system, sort, onlineOnly, page, pageSize, retry])

  function updateParams(patch: Record<string, string>, opts?: { scrollToPanel?: boolean }) {
    const next = new URLSearchParams(searchParams)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if (!('page' in patch)) next.delete('page')
    if (patch.category === 'offline') next.delete('online')
    setSearchParams(next)
    if (opts?.scrollToPanel) {
      panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  function handleSelectCategory(nextCat: string) {
    updateParams({ category: nextCat })
    if (layoutRef.current && layoutRef.current.getBoundingClientRect().top < 0) {
      layoutRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  function handleResetFilters() {
    setSearchInput('')
    setSearchParams(new URLSearchParams())
  }

  const activeCategoryMeta = useMemo(
    () => categories.find((c) => c.key === category),
    [categories, category],
  )
  const activeSystemMeta = useMemo(
    () => systems.find((s) => s.key === system),
    [systems, system],
  )

  const hasActiveFilters = Boolean(category || system || q || onlineOnly || sort !== 'default')
  const systemTotalCount = useMemo(
    () => systems.reduce((acc, s) => acc + s.count, 0),
    [systems],
  )
  const pageNumbers = useMemo(() => buildPageNumbers(page, totalPages), [page, totalPages])
  const rangeStart = total > 0 ? (page - 1) * pageSize + 1 : 0
  const rangeEnd = Math.min(page * pageSize, total)

  const listSeo = useMemo(() => {
    const countNum = totalAll ?? total
    const catTitle = activeCategoryMeta ? `${activeCategoryMeta.name} · ` : ''
    const sysTitle = activeSystemMeta ? `${activeSystemMeta.short_name} · ` : ''
    return {
      title: `${catTitle}${sysTitle}API 中转站导航与 30 天可用率监控${countNum > 0 ? `（共 ${countNum.toLocaleString('zh-CN')} 家）` : ''} · ${SITE_NAME}`,
      description: '按高可用、开放注册、极速低延迟、免费公益与底层系统（New API / Sub2API 等）分类浏览各 AI API 中转站，定时只读探测延迟与近 30 天在线心跳。',
      canonicalPath: '/relays',
      robots: hasActiveFilters || page > 1 ? 'noindex, follow' : 'index, follow',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'API 中转站导航与可用率监控',
          url: buildCanonicalUrl('/relays'),
          inLanguage: 'zh-CN',
        },
        buildBreadcrumbJsonLd([
          { name: '首页', path: '/' },
          { name: 'API 中转站', path: '/relays' },
        ]),
      ],
    }
  }, [totalAll, total, activeCategoryMeta, activeSystemMeta, hasActiveFilters, page])
  usePageSeo(listSeo)

  return (
    <div className="catalog-layout relays-layout" ref={layoutRef}>
      <RelayCategoryNav
        categories={categories}
        totalAll={totalAll}
        active={category}
        onSelect={handleSelectCategory}
      />

      <div className="catalog-content">
        <section className="market-panel relays-panel" ref={panelRef} aria-label="API 中转站列表">
          <div className="market-controls">
            <div className="relays-head">
              <div>
                <span className="kicker">API RELAY DIRECTORY</span>
                <h1>
                  {activeCategoryMeta ? activeCategoryMeta.name : '全部 API 中转站'}
                  {activeSystemMeta ? ` · ${activeSystemMeta.short_name}` : ''}
                </h1>
                <p className="muted relays-desc">
                  {activeCategoryMeta
                    ? activeCategoryMeta.description
                    : '定时只读探测各中转站可达性、响应延迟、底层系统与开放注册状态，展示近 30 天在线心跳历史。'}
                </p>
              </div>
              <button type="button" className="btn" onClick={() => openSubmitModal('relay')}>
                + 提交中转站收录
              </button>
            </div>

            <div className="catalog-toolbar relays-toolbar">
              <form
                className="toolbar-search"
                role="search"
                onSubmit={(e) => {
                  e.preventDefault()
                  updateParams({ q: searchInput.trim() })
                }}
              >
                <svg className="line-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="10.5" cy="10.5" r="7.5" />
                  <path d="m16 16 5 5" />
                </svg>
                <input
                  type="search"
                  aria-label="搜索中转站名称或域名"
                  placeholder="搜索中转站名称或域名…"
                  value={searchInput}
                  onChange={(e) => {
                    const val = e.target.value
                    setSearchInput(val)
                    if (!val.trim() && q) updateParams({ q: '' })
                  }}
                />
                <button type="submit" className="btn primary">搜索</button>
              </form>

              <div className="relays-select-group">
                <SelectMenu
                  ariaLabel="排序方式"
                  className="relays-select"
                  value={sort}
                  options={RELAY_SORT_OPTIONS}
                  onChange={(next) => updateParams({ sort: next === 'default' ? '' : next })}
                  icon="sort"
                  size="lg"
                  minMenuWidth={184}
                />

                <SelectMenu
                  ariaLabel="每页显示数量"
                  className="relays-select"
                  value={String(pageSize)}
                  options={RELAY_PAGE_SIZE_OPTIONS}
                  onChange={(next) => updateParams({ page_size: next === '24' ? '' : next })}
                  size="lg"
                  minMenuWidth={124}
                />
              </div>

              {hasActiveFilters && (
                <button type="button" className="reset-button" onClick={handleResetFilters}>
                  重置筛选
                </button>
              )}
            </div>

            <div className="facet-strip relays-system-strip" role="group" aria-label="按中转站底层系统筛选">
              <span className="relays-strip-label">系统</span>
              <button
                type="button"
                className={`facet-chip${!system ? ' active' : ''}`}
                aria-pressed={!system}
                onClick={() => updateParams({ system: '' })}
              >
                <span>全部系统</span>
                <small className="mono">{systemTotalCount}</small>
              </button>
              {systems.map((sys) => {
                const isSelected = system === sys.key
                return (
                  <button
                    key={sys.key}
                    type="button"
                    className={`facet-chip${isSelected ? ' active' : ''}`}
                    aria-pressed={isSelected}
                    title={sys.description}
                    onClick={() => updateParams({ system: isSelected ? '' : sys.key })}
                  >
                    <span>{sys.name}</span>
                    <small className="mono">{sys.count}</small>
                  </button>
                )
              })}

              {category !== 'offline' && (
                <>
                  <span className="relays-strip-divider" aria-hidden="true" />
                  <button
                    type="button"
                    className={`facet-chip${onlineOnly ? ' active-green' : ''}`}
                    aria-pressed={onlineOnly}
                    onClick={() => updateParams({ online: onlineOnly ? '' : '1' })}
                  >
                    <span>仅看当前在线</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="results-heading relays-results-bar">
            <span className="muted">
              {loading && items.length === 0
                ? '正在加载中转站目录…'
                : total > 0
                  ? `显示第 ${rangeStart}–${rangeEnd} 家，共 ${total.toLocaleString('zh-CN')} 家中转站`
                  : '暂无符合条件的中转站'}
            </span>
            {totalPages > 1 && (
              <span className="muted mono">
                第 {page} / {totalPages} 页
              </span>
            )}
          </div>
        </section>

        {failed ? (
          <section className="panel list-state">
            <span>加载中转站列表失败，请稍后重试。</span>
            <button type="button" className="btn" onClick={() => setRetry((n) => n + 1)}>
              重新加载
            </button>
          </section>
        ) : !loading && items.length === 0 ? (
          <section className="panel list-state">
            <span>当前分类与系统条件下暂无匹配的中转站。</span>
            {hasActiveFilters && (
              <button type="button" className="btn primary" onClick={handleResetFilters}>
                查看全部中转站
              </button>
            )}
          </section>
        ) : (
          <div className={`card-grid relays-grid${loading ? ' is-loading' : ''}`} aria-busy={loading}>
            {items.map((r) => {
              const isOpenReg = r.register_enabled === true || r.tags.includes('open_registration')
              const tags = visibleRelayTags(r)
              const sysLabel = r.system_label || (r.system === 'new_api' ? 'New API' : r.system === 'sub2api' ? 'Sub2API' : '其他系统')
              const sysTitle = r.version ? `${sysLabel} · 版本 ${r.version}` : sysLabel
              return (
                <article key={r.id} className="entity-card relay-card">
                  <div className="relay-card-head">
                    <Link
                      to={`/relays/${encodeURIComponent(r.id)}`}
                      className="relay-card-title"
                      title={r.name}
                    >
                      {r.name}
                    </Link>
                    <span className={`pill ${r.online ? 'green' : 'red'}`}>
                      {r.online ? '在线' : '异常'}
                    </span>
                  </div>

                  <div className="muted mono relay-card-meta">
                    <span className="truncate" title={r.hostname}>{r.hostname}</span>
                    {r.latency_ms > 0 && (
                      <span className={r.online && r.latency_ms < 300 ? 'relay-fast-lat' : undefined}>
                        · {r.latency_ms}ms
                      </span>
                    )}
                    {r.uptime_30d_pct !== null && <span>· 30天 {r.uptime_30d_pct}%</span>}
                  </div>

                  <div className="relay-card-tags">
                    <span className={systemPillClass(r.system)} title={sysTitle}>
                      {sysLabel}
                    </span>
                    {isOpenReg && <span className="pill green">开放注册</span>}
                    {tags.slice(0, 3).map((t) => (
                      <span key={t.key} className={`pill ${t.tone}`}>
                        {t.label}
                      </span>
                    ))}
                  </div>

                  <div>
                    <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>
                      近 30 天在线心跳
                    </div>
                    <RelayHeartbeatStrip days={r.heartbeat_30d} />
                  </div>

                  <div className="relay-card-actions">
                    <Link to={`/relays/${encodeURIComponent(r.id)}`} className="btn" style={{ flex: 1 }}>
                      历史详情
                    </Link>
                    <FavoriteButton targetType="relay" targetId={r.id} size="sm" showLabel={false} />
                    {r.url && (
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noopener noreferrer nofollow ugc"
                        className="btn primary"
                      >
                        访问 ↗
                      </a>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {totalPages > 1 && (
          <nav className="panel pager relays-pager" aria-label="中转站分页导航">
            <span>
              第 <b className="mono">{rangeStart}–{rangeEnd}</b> 家 / 共 <b className="mono">{total.toLocaleString('zh-CN')}</b> 家
            </span>
            <div className="pager-controls">
              <button
                type="button"
                className="btn"
                disabled={page <= 1}
                onClick={() => updateParams({ page: page - 1 <= 1 ? '' : String(page - 1) }, { scrollToPanel: true })}
              >
                上一页
              </button>
              <div className="pager-pages">
                {pageNumbers.map((num, idx) =>
                  num === 'ellipsis' ? (
                    <span key={`el-${idx}`} className="pager-ellipsis" aria-hidden="true">
                      …
                    </span>
                  ) : (
                    <button
                      key={num}
                      type="button"
                      className={`btn pager-num mono${num === page ? ' primary' : ''}`}
                      aria-current={num === page ? 'page' : undefined}
                      onClick={() =>
                        updateParams({ page: num === 1 ? '' : String(num) }, { scrollToPanel: true })
                      }
                    >
                      {num}
                    </button>
                  ),
                )}
              </div>
              <button
                type="button"
                className="btn"
                disabled={page >= totalPages}
                onClick={() => updateParams({ page: String(page + 1) }, { scrollToPanel: true })}
              >
                下一页
              </button>
            </div>
          </nav>
        )}
      </div>
    </div>
  )
}

export function RelayDetailPage() {
  const { relayId } = useParams()
  const [relay, setRelay] = useState<PublicRelay | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!relayId) return
    publicApi
      .relayDetail(relayId, 30)
      .then(setRelay)
      .catch((e) => setErr(e instanceof Error ? e.message : '加载失败'))
  }, [relayId])

  const detailSeo = useMemo(() => {
    const canonicalPath = relayId ? `/relays/${encodeURIComponent(relayId)}` : '/relays'
    if (err) {
      return {
        title: `中转站未找到 (404) · ${SITE_NAME}`,
        description: '该 API 中转站不存在或已移出公开目录，请返回 Lowb.cc 查看其他在线中转站。',
        canonicalPath,
        robots: 'noindex, nofollow',
      }
    }
    if (!relay) {
      return {
        title: `API 中转站可用率监控详情 · ${SITE_NAME}`,
        description: '查看 API 中转站近 30 天在线心跳、可用率与平均响应延迟。',
        canonicalPath,
      }
    }
    const statusTxt = relay.online ? '在线' : '异常'
    const upTxt = relay.uptime_30d_pct !== null ? `${relay.uptime_30d_pct}%` : '—'
    const sysTxt = relay.system_label ? `，系统类型：${relay.system_label}` : ''
    const desc = `${relay.name}（${relay.hostname}）当前状态：${statusTxt}${sysTxt}，HTTP ${relay.http_status || '—'}，响应延迟 ${relay.latency_ms}ms，近 30 天可用率 ${upTxt}。`
    return {
      title: `${relay.name} · API 中转站状态与 30 天可用率监控 · ${SITE_NAME}`,
      description: desc,
      canonicalPath,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: relay.name,
          applicationCategory: 'DeveloperApplication',
          url: buildCanonicalUrl(canonicalPath),
          description: desc,
        },
        buildBreadcrumbJsonLd([
          { name: '首页', path: '/' },
          { name: 'API 中转站', path: '/relays' },
          { name: relay.name, path: canonicalPath },
        ]),
      ],
    }
  }, [relayId, err, relay])
  usePageSeo(detailSeo)

  if (err) {
    return (
      <section className="panel">
        <p className="muted">{err}</p>
        <Link to="/relays" className="btn">
          返回中转站导航
        </Link>
      </section>
    )
  }
  if (!relay) return <section className="panel muted">正在加载中转站监控历史…</section>

  const isOpenReg = relay.register_enabled === true || relay.tags.includes('open_registration')
  const tags = visibleRelayTags(relay)
  const sysLabel = relay.system_label || (relay.system === 'new_api' ? 'New API' : relay.system === 'sub2api' ? 'Sub2API' : '其他系统')

  return (
    <>
      <div className="breadcrumb">
        <Link to="/">首页</Link>
        <span>/</span>
        <Link to="/relays">API 中转站</Link>
        <span>/</span>
        <b>{relay.name}</b>
      </div>

      <section className="hero-card">
        <div className="hero-row">
          <div>
            <span className="kicker">RELAY STATUS & HISTORY</span>
            <h1>{relay.name}</h1>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              <span className={`pill ${relay.online ? 'green' : 'red'}`}>{relay.online ? '在线' : '异常'}</span>
              <span className={systemPillClass(relay.system)}>
                系统：{sysLabel}
                {relay.version ? ` (${relay.version})` : ''}
              </span>
              {isOpenReg && <span className="pill green">开放注册</span>}
              {tags.map((t) => (
                <span key={t.key} className={`pill ${t.tone}`}>
                  {t.label}
                </span>
              ))}
            </div>
            <p className="muted mono" style={{ margin: 0 }}>
              {relay.hostname} · HTTP {relay.http_status || '—'} · 延迟 {relay.latency_ms}ms · 30 天可用率{' '}
              {relay.uptime_30d_pct !== null ? `${relay.uptime_30d_pct}%` : '—'} · 最近检测{' '}
              {formatTime(relay.last_checked_at)}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <FavoriteButton targetType="relay" targetId={relay.id} size="md" />
            {relay.url && (
              <a href={relay.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="btn primary">
                打开站点 ↗
              </a>
            )}
          </div>
        </div>
        <div style={{ marginTop: 14 }}>
          <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>
            近 30 天每日在线心跳（绿 ≥95% / 黄 50-94% / 红 &lt;50%）
          </div>
          <RelayHeartbeatStrip days={relay.heartbeat_30d} />
        </div>
      </section>

      <EntityBarChart points={relay.heartbeat_30d} metric="avg_latency_ms" title="近 30 天平均响应延迟 (ms)" />
    </>
  )
}
