import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { formatTime, publicApi } from '../api'
import type { PublicOverview } from '../api'
import { useAuth } from '../auth'
import { SubmitModalProvider, useSubmitModal } from './SubmitModal'
import type { PresetEntityType } from './SubmitModal'
import './auth.css'

const navItems = [
  {
    to: '/', label: '商品目录',
    icon: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  },
  {
    to: '/changes', label: '价格异动', mod: 'changes',
    icon: 'M2 17 9 10l5 5 8-9 M16 6h6v6',
  },
  {
    to: '/shops', label: '小店榜', mod: 'shops',
    icon: 'M4 13v8h16v-8 M3 8l2-5h14l2 5v1a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z M9 21v-5h6v5',
  },
  {
    to: '/relays', label: 'API 中转站', mod: 'relays',
    icon: 'M3 4h18v6H3z M3 14h18v6H3z M7 7h1 M7 17h1',
  },
  {
    to: '/suppliers', label: '货源供应商', mod: 'suppliers',
    icon: 'm12 2 9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5',
  },
]

function inferPresetType(pathname: string): PresetEntityType {
  if (pathname.startsWith('/relays')) return 'relay'
  if (pathname.startsWith('/suppliers')) return 'supplier'
  return 'shop'
}

function MarketStats({ overview }: { overview?: PublicOverview }) {
  const synced = overview?.last_synced_at
  const syncLabel = formatTime(synced)
  const compactTime = syncLabel.replace(/^\d+\//, '').replace(/:\d{2}$/, '')
  return (
    <section className="masthead" aria-label="市场概览">
      <div className="market-title">
        <strong>市场概览</strong>
        {synced && (
          <span title={syncLabel}>
            <time className="sync-full">最近同步 {syncLabel}</time>
            <time className="sync-compact">{compactTime} 更新</time>
          </span>
        )}
      </div>
      <div className="header-stats mono" aria-busy={!overview}>
        <span>在售商品 <b>{overview?.product_count.toLocaleString('zh-CN') ?? '—'}</b></span>
        <span>收录小店 <b>{overview?.shop_count.toLocaleString('zh-CN') ?? '—'}</b></span>
        <span>在线中转站 <b>{overview ? <>{overview.relay_online_count}<small> / {overview.relay_count}</small></> : '—'}</b></span>
        <span>24h 异动 <b>{overview?.changes_24h.toLocaleString('zh-CN') ?? '—'}</b></span>
      </div>
    </section>
  )
}

function UserHeaderControl() {
  const navigate = useNavigate()
  const { user, favoritesCount, openAuthModal, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [menuOpen])

  if (!user) {
    return (
      <button
        type="button"
        className="user-nav-btn primary"
        onClick={() => openAuthModal('login')}
      >
        登录 / 注册
      </button>
    )
  }

  const initial = (user.nickname || user.email).slice(0, 1).toUpperCase()
  return (
    <div className="user-menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className="user-nav-btn"
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        onClick={() => setMenuOpen((v) => !v)}
      >
        <span className="user-avatar-dot" aria-hidden="true">{initial}</span>
        <span className="user-menu-name">{user.nickname}</span>
      </button>
      {menuOpen && (
        <div className="user-menu-dropdown" role="menu">
          <div className="user-menu-header">
            <strong>{user.nickname}</strong>
            <span>{user.email}</span>
          </div>
          <Link
            to="/me/favorites"
            className="user-menu-item"
            role="menuitem"
            onClick={() => setMenuOpen(false)}
          >
            <span>我的收藏</span>
            <span className="user-menu-badge mono">{favoritesCount.total}</span>
          </Link>
          <Link
            to="/me"
            className="user-menu-item"
            role="menuitem"
            onClick={() => setMenuOpen(false)}
          >
            <span>账号与安全</span>
          </Link>
          <button
            type="button"
            className="user-menu-item danger"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false)
              void logout().then(() => navigate('/'))
            }}
          >
            <span>退出登录</span>
          </button>
        </div>
      )}
    </div>
  )
}

function LayoutShell({
  children,
  overview,
}: {
  children: ReactNode
  overview: PublicOverview | null | undefined
}) {
  const { pathname } = useLocation()
  const { openSubmitModal } = useSubmitModal()

  const activePath = /^\/(platforms|categories|products)\//.test(pathname) ? '/' : '/' + pathname.split('/')[1]
  const visibleItems = navItems.filter((item) => !item.mod || overview?.modules[item.mod] !== false)
  const preset = inferPresetType(pathname)

  return (
    <div className="site-shell">
      <header className="site-header">
        <div className="site-header-inner">
          <Link className="brand" to="/" aria-label="Lowb.cc 行情首页">
            <img className="brand-mark" src="/lowb.svg" width="40" height="40" alt="" />
            <span className="brand-wordmark" lang="en">Lowb<span>.cc</span></span>
            <span className="brand-title">行情</span>
          </Link>
          <nav className="nav-links" aria-label="主导航">
            {visibleItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="nav-link"
                aria-current={item.to === activePath ? 'page' : undefined}
                onClick={() => { if (item.to === pathname) window.scrollTo(0, 0) }}
              >
                <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24">
                  <path d={item.icon} />
                </svg>
                <span className="nav-label">{item.label}</span>
              </Link>
            ))}
          </nav>
          <div className="notice-bar">
            <button
              type="button"
              className="submit-trigger"
              onClick={() => openSubmitModal(preset)}
            >
              <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24">
                <path d="M12 5v14 M5 12h14" />
              </svg>
              提交收录
            </button>
            <Link
              to="/cli"
              className="terms-link"
              aria-current={activePath === '/cli' ? 'page' : undefined}
            >
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24">
                <path d="m4 17 6-6-6-6 M12 19h8" />
              </svg>
              CLI
            </Link>
            <Link to="/terms" className="terms-link">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24">
                <path d="m12 2 9 4v5c0 5-4 9-9 11-5-2-9-6-9-11V6z M8 12l3 3 5-6" />
              </svg>
              采购须知
            </Link>
            <UserHeaderControl />
          </div>
        </div>
      </header>

      <main className="container">
        {overview !== null && <MarketStats overview={overview} />}
        {children}
      </main>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <div>
            <strong>Lowb.cc 行情</strong> · 报价来自公开渠道，交易前请核实价格与售后
          </div>
          <div className="site-footer-links">
            <button
              type="button"
              className="footer-action-link"
              onClick={() => openSubmitModal(preset)}
            >
              提交收录
            </button>
            {overview?.modules.changes !== false && <Link to="/changes">异动追踪</Link>}
            <Link to="/cli">CLI 接入</Link>
            <a href="/llms.txt">llms.txt</a>
            <Link to="/terms">采购须知</Link>
            <Link to="/privacy">隐私声明</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()
  const previousPath = useRef(pathname)
  const lastTrackedRef = useRef<{ path: string; at: number } | null>(null)
  const sentInitialRef = useRef(false)

  useEffect(() => {
    if (navigationType === 'PUSH' && previousPath.current !== pathname) window.scrollTo(0, 0)
    previousPath.current = pathname
  }, [pathname, navigationType])

  // 公开站轻量页面访问埋点（静默发送，失败不阻塞 UI；3 秒内同路径防抖）
  useEffect(() => {
    const now = Date.now()
    const last = lastTrackedRef.current
    if (last && last.path === pathname && now - last.at < 3000) {
      return
    }
    lastTrackedRef.current = { path: pathname, at: now }
    const ref = !sentInitialRef.current ? document.referrer || '' : ''
    sentInitialRef.current = true
    void publicApi.recordPageview(pathname, ref).catch(() => undefined)
  }, [pathname])

  // 加载时优先展示会话快照（消除整页刷新闪烁），后台静默拉取最新数据覆盖；首次失败时收起。
  const [overview, setOverview] = useState<PublicOverview | null | undefined>(() =>
    publicApi.peekOverview(),
  )

  const refreshOverview = useCallback(() => {
    publicApi
      .overview()
      .then(setOverview)
      .catch(() => setOverview((prev) => (prev === undefined ? null : prev)))
  }, [])

  useEffect(() => {
    refreshOverview()
  }, [refreshOverview])

  return (
    <SubmitModalProvider onPublished={refreshOverview}>
      <LayoutShell overview={overview}>{children}</LayoutShell>
    </SubmitModalProvider>
  )
}
