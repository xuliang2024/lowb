import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { authApi, formatPrice, formatTime, meApi } from '../api'
import type { FavoriteTargetType, PublicFavoriteItem } from '../api'
import { useAuth } from '../auth'
import { SITE_NAME, usePageSeo } from '../lib/seo'
import '../components/auth.css'

type AccountTab = 'favorites' | 'security'
type FavFilter = 'all' | FavoriteTargetType

const TYPE_META: Record<FavoriteTargetType, { label: string; tone: string }> = {
  product: { label: '商品', tone: 'sky' },
  shop: { label: '小店', tone: 'green' },
  relay: { label: '中转站', tone: 'amber' },
  supplier: { label: '供应商', tone: 'muted' },
}

export function AccountPage({ defaultTab = 'favorites' }: { defaultTab?: AccountTab }) {
  const location = useLocation()
  const navigate = useNavigate()
  const {
    user,
    authReady,
    favoritesCount,
    openAuthModal,
    logout,
    logoutAll,
    refreshProfile,
    applySession,
    markFavoriteLocal,
  } = useAuth()

  const activeTab: AccountTab = location.pathname.startsWith('/me/favorites') ? 'favorites' : defaultTab

  const seo = useMemo(
    () => ({
      title: `${activeTab === 'favorites' ? '我的收藏' : '账号设置'} · ${SITE_NAME}`,
      canonicalPath: activeTab === 'favorites' ? '/me/favorites' : '/me',
      robots: 'noindex, nofollow',
    }),
    [activeTab],
  )
  usePageSeo(seo)

  // 收藏列表状态
  const [favType, setFavType] = useState<FavFilter>('all')
  const [favPage, setFavPage] = useState(1)
  const [favItems, setFavItems] = useState<PublicFavoriteItem[]>([])
  const [favTotal, setFavTotal] = useState(0)
  const [favTotalPages, setFavTotalPages] = useState(1)
  const [favLoading, setFavLoading] = useState(false)
  const [favErr, setFavErr] = useState('')
  const [editingKey, setEditingKey] = useState('')
  const [editingNote, setEditingNote] = useState('')

  // 资料与安全状态
  const [nickname, setNickname] = useState('')
  const [profileBusy, setProfileBusy] = useState(false)
  const [profileMsg, setProfileMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const [oldPwd, setOldPwd] = useState('')
  const [newPwd, setNewPwd] = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')
  const [pwdBusy, setPwdBusy] = useState(false)
  const [pwdMsg, setPwdMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const [verifySending, setVerifySending] = useState(false)
  const [verifyMsg, setVerifyMsg] = useState('')

  useEffect(() => {
    if (user) setNickname(user.nickname)
  }, [user])

  const loadFavorites = useCallback(async () => {
    if (!user) return
    setFavLoading(true)
    setFavErr('')
    try {
      const res = await meApi.favorites({ type: favType, page: favPage, page_size: 20 })
      setFavItems(res.items)
      setFavTotal(res.total)
      setFavTotalPages(res.total_pages)
    } catch (err) {
      setFavErr(err instanceof Error ? err.message : '加载收藏列表失败')
    } finally {
      setFavLoading(false)
    }
  }, [user, favType, favPage])

  useEffect(() => {
    if (user && activeTab === 'favorites') {
      void loadFavorites()
    }
  }, [user, activeTab, loadFavorites])

  async function onRemoveFavorite(item: PublicFavoriteItem) {
    try {
      await meApi.removeFavorite(item.target_type, item.target_id)
      markFavoriteLocal(item.target_type, item.target_id, false)
      setFavItems((prev) => prev.filter((x) => x.id !== item.id))
      setFavTotal((prev) => Math.max(0, prev - 1))
    } catch (err) {
      setFavErr(err instanceof Error ? err.message : '取消收藏失败')
    }
  }

  async function onSaveNote(item: PublicFavoriteItem) {
    try {
      const updated = await meApi.updateFavoriteNote(item.target_type, item.target_id, editingNote)
      setFavItems((prev) => prev.map((x) => (x.id === item.id ? updated : x)))
      setEditingKey('')
    } catch (err) {
      setFavErr(err instanceof Error ? err.message : '保存备注失败')
    }
  }

  async function onSaveProfile(e: React.FormEvent) {
    e.preventDefault()
    if (!nickname.trim() || profileBusy) return
    setProfileBusy(true)
    setProfileMsg(null)
    try {
      await meApi.updateProfile(nickname.trim())
      await refreshProfile()
      setProfileMsg({ kind: 'ok', text: '个人资料已更新' })
    } catch (err) {
      setProfileMsg({ kind: 'err', text: err instanceof Error ? err.message : '保存失败' })
    } finally {
      setProfileBusy(false)
    }
  }

  async function onChangePassword(e: React.FormEvent) {
    e.preventDefault()
    if (pwdBusy) return
    setPwdMsg(null)
    if (newPwd !== confirmPwd) {
      setPwdMsg({ kind: 'err', text: '两次输入的新密码不一致' })
      return
    }
    setPwdBusy(true)
    try {
      const res = await meApi.changePassword(oldPwd, newPwd)
      applySession(res)
      setOldPwd('')
      setNewPwd('')
      setConfirmPwd('')
      setPwdMsg({ kind: 'ok', text: '密码修改成功，其余设备已强制下线' })
    } catch (err) {
      setPwdMsg({ kind: 'err', text: err instanceof Error ? err.message : '修改密码失败' })
    } finally {
      setPwdBusy(false)
    }
  }

  async function onResendVerify() {
    if (verifySending) return
    setVerifySending(true)
    setVerifyMsg('')
    try {
      const res = await authApi.resendVerify()
      setVerifyMsg(res.message)
    } catch (err) {
      setVerifyMsg(err instanceof Error ? err.message : '发送失败')
    } finally {
      setVerifySending(false)
    }
  }

  if (!authReady) {
    return <section className="panel muted">正在恢复登录状态…</section>
  }

  if (!user) {
    return (
      <section className="hero-card" style={{ maxWidth: 520, margin: '28px auto', textAlign: 'center' }}>
        <span className="kicker">PERSONAL CENTER</span>
        <h1>登录后查看我的收藏与个人中心</h1>
        <p className="muted" style={{ marginBottom: 18 }}>
          登录后可跨设备同步收藏的商品、小店与 API 中转站，并为后续订单与托管采购 Agent 服务做好准备。
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          <button type="button" className="btn primary" onClick={() => openAuthModal('login')}>
            立即登录
          </button>
          <button type="button" className="btn" onClick={() => openAuthModal('register')}>
            免费注册
          </button>
        </div>
      </section>
    )
  }

  const initial = (user.nickname || user.email).slice(0, 1).toUpperCase()

  return (
    <div className="account-layout">
      <aside className="account-sidebar">
        <div className="account-profile-mini">
          <span className="account-avatar-lg" aria-hidden="true">{initial}</span>
          <div style={{ minWidth: 0 }}>
            <strong style={{ display: 'block', fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user.nickname}
            </strong>
            <span className="muted" style={{ fontSize: 12, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user.email}
            </span>
          </div>
        </div>

        <nav className="account-nav" aria-label="个人中心导航">
          <button
            type="button"
            className={`account-nav-btn${activeTab === 'favorites' ? ' active' : ''}`}
            onClick={() => navigate('/me/favorites')}
          >
            <span>我的收藏</span>
            <span className="user-menu-badge mono">{favoritesCount.total}</span>
          </button>
          <button
            type="button"
            className={`account-nav-btn${activeTab === 'security' ? ' active' : ''}`}
            onClick={() => navigate('/me')}
          >
            <span>账号与安全</span>
            <span className="pill muted" style={{ fontSize: 11 }}>{user.plan.toUpperCase()}</span>
          </button>
        </nav>

        <div className="account-future-card">
          <strong>即将上线</strong>
          <div>我的订单与托管 AI 采购 Agent 额度将直接接入当前账号。</div>
        </div>

        <button
          type="button"
          className="btn"
          style={{ width: '100%', justifyContent: 'center' }}
          onClick={() => void logout().then(() => navigate('/'))}
        >
          退出登录
        </button>
      </aside>

      <div className="account-section-grid">
        {activeTab === 'favorites' ? (
          <section className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
              <div>
                <h1 style={{ margin: 0, fontSize: 20 }}>我的收藏</h1>
                <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
                  实时同步最新报价、库存与中转站在线状态
                </p>
              </div>
              <button type="button" className="btn" onClick={() => void loadFavorites()} disabled={favLoading}>
                刷新状态
              </button>
            </div>

            <div className="fav-filter-bar" role="tablist">
              {(
                [
                  { key: 'all', label: '全部', count: favoritesCount.total },
                  { key: 'product', label: '商品', count: favoritesCount.product },
                  { key: 'shop', label: '小店', count: favoritesCount.shop },
                  { key: 'relay', label: 'API 中转站', count: favoritesCount.relay },
                  { key: 'supplier', label: '供应商', count: favoritesCount.supplier },
                ] as { key: FavFilter; label: string; count: number }[]
              ).map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  role="tab"
                  aria-selected={favType === chip.key}
                  className={`fav-filter-chip${favType === chip.key ? ' active' : ''}`}
                  onClick={() => {
                    setFavType(chip.key)
                    setFavPage(1)
                  }}
                >
                  <span>{chip.label}</span>
                  <span className="mono">{chip.count}</span>
                </button>
              ))}
            </div>

            {favErr && <div className="auth-alert err">{favErr}</div>}

            {favLoading && favItems.length === 0 ? (
              <p className="muted">正在加载收藏列表…</p>
            ) : favItems.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 12px' }}>
                <p className="muted" style={{ marginBottom: 14 }}>
                  当前分类下还没有收藏条目，去逛逛行情目录并点亮星标吧。
                </p>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                  <Link to="/" className="btn primary">浏览商品目录</Link>
                  <Link to="/shops" className="btn">看小店榜</Link>
                  <Link to="/relays" className="btn">看中转站</Link>
                </div>
              </div>
            ) : (
              <div className="fav-list">
                {favItems.map((item) => {
                  const meta = TYPE_META[item.target_type]
                  const rowKey = `${item.target_type}:${item.target_id}`
                  const isEditing = editingKey === rowKey
                  return (
                    <article
                      key={item.id}
                      className={`fav-row-card${item.unavailable ? ' is-unavailable' : ''}`}
                    >
                      <div className="fav-row-top">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
                            <span className={`pill ${meta.tone}`}>{meta.label}</span>
                            {item.unavailable && <span className="pill red">已下架 / 不可用</span>}
                            {item.target_type === 'product' && !item.unavailable && (
                              item.stock_status === 'available' ? (
                                <span className="pill green">
                                  有货{item.stock_count !== null ? ` (${item.stock_count})` : ''}
                                </span>
                              ) : item.stock_status === 'out_of_stock' ? (
                                <span className="pill amber">暂时缺货</span>
                              ) : (
                                <span className="pill muted">库存待确认</span>
                              )
                            )}
                            {item.target_type === 'relay' && !item.unavailable && item.online !== null && (
                              <span className={`pill ${item.online ? 'green' : 'red'}`}>
                                {item.online ? '在线' : '异常'}
                                {item.latency_ms ? ` · ${item.latency_ms}ms` : ''}
                              </span>
                            )}
                            {item.target_type === 'shop' && !item.unavailable && item.product_count !== null && (
                              <span className="pill muted mono">
                                在售 {item.product_count} / 有货 {item.in_stock_count ?? 0}
                              </span>
                            )}
                            {item.category_name && <span className="pill muted">{item.category_name}</span>}
                          </div>

                          {item.unavailable ? (
                            <span className="fav-row-title">{item.title}</span>
                          ) : (
                            <Link to={item.detail_path} className="fav-row-title">
                              {item.title}
                            </Link>
                          )}

                          <div className="muted" style={{ fontSize: 12.5, marginTop: 3 }}>
                            {item.subtitle && <span>{item.subtitle} · </span>}
                            <span>收藏于 {formatTime(item.created_at)}</span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          {item.price !== null && (
                            <strong className="mono" style={{ fontSize: 17, color: 'var(--brand)' }}>
                              {formatPrice(item.price, item.currency)}
                            </strong>
                          )}
                          {!item.unavailable && (
                            <Link to={item.detail_path} className="btn">
                              查看详情
                            </Link>
                          )}
                          <button
                            type="button"
                            className="btn"
                            onClick={() => void onRemoveFavorite(item)}
                          >
                            取消收藏
                          </button>
                        </div>
                      </div>

                      <div className="fav-row-note-box">
                        {isEditing ? (
                          <>
                            <input
                              type="text"
                              className="fav-row-note-input"
                              maxLength={200}
                              placeholder="添加个人备注（如：等降价再买、主力小店）"
                              value={editingNote}
                              onChange={(e) => setEditingNote(e.target.value)}
                            />
                            <button type="button" className="btn primary" onClick={() => void onSaveNote(item)}>
                              保存
                            </button>
                            <button type="button" className="btn" onClick={() => setEditingKey('')}>
                              取消
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="muted" style={{ fontSize: 12.5 }}>
                              备注：{item.note || '无'}
                            </span>
                            <button
                              type="button"
                              className="auth-link-btn"
                              onClick={() => {
                                setEditingKey(rowKey)
                                setEditingNote(item.note || '')
                              }}
                            >
                              {item.note ? '编辑备注' : '+ 添加备注'}
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            )}

            {favTotalPages > 1 && (
              <div className="pager" style={{ marginTop: 14 }}>
                <span>共 {favTotal} 条收藏</span>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn"
                    disabled={favPage <= 1}
                    onClick={() => setFavPage((p) => p - 1)}
                  >
                    上一页
                  </button>
                  <span className="mono">{favPage} / {favTotalPages}</span>
                  <button
                    type="button"
                    className="btn"
                    disabled={favPage >= favTotalPages}
                    onClick={() => setFavPage((p) => p + 1)}
                  >
                    下一页
                  </button>
                </div>
              </div>
            )}
          </section>
        ) : (
          <>
            <section className="panel">
              <h1 style={{ margin: '0 0 14px', fontSize: 20 }}>账号资料</h1>
              <div className="account-kv-grid">
                <div className="account-kv">
                  <small>账号 UID</small>
                  <b className="mono">{user.uid}</b>
                </div>
                <div className="account-kv">
                  <small>注册邮箱</small>
                  <b>{user.email}</b>
                </div>
                <div className="account-kv">
                  <small>邮箱验证</small>
                  <b>
                    {user.email_verified ? (
                      <span className="pill green">已验证</span>
                    ) : (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <span className="pill amber">未验证</span>
                        <button
                          type="button"
                          className="auth-link-btn"
                          disabled={verifySending}
                          onClick={() => void onResendVerify()}
                        >
                          {verifySending ? '发送中…' : '发送验证邮件'}
                        </button>
                      </span>
                    )}
                  </b>
                </div>
                <div className="account-kv">
                  <small>当前套餐档位</small>
                  <b className="mono">{user.plan.toUpperCase()}</b>
                </div>
              </div>
              {verifyMsg && <div className="auth-alert ok">{verifyMsg}</div>}

              <form onSubmit={onSaveProfile} style={{ maxWidth: 420 }}>
                {profileMsg && (
                  <div className={`auth-alert ${profileMsg.kind}`}>{profileMsg.text}</div>
                )}
                <div className="auth-field">
                  <label htmlFor="acc-nick">展示昵称（发表商品评价时默认使用）</label>
                  <input
                    id="acc-nick"
                    type="text"
                    required
                    maxLength={64}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn primary" disabled={profileBusy}>
                  {profileBusy ? '保存中…' : '保存昵称'}
                </button>
              </form>
            </section>

            <section className="panel">
              <h2 style={{ margin: '0 0 14px', fontSize: 18 }}>修改密码与设备安全</h2>
              <form onSubmit={onChangePassword} style={{ maxWidth: 420 }}>
                {pwdMsg && <div className={`auth-alert ${pwdMsg.kind}`}>{pwdMsg.text}</div>}
                <div className="auth-field">
                  <label htmlFor="acc-old-pwd">当前密码</label>
                  <input
                    id="acc-old-pwd"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={oldPwd}
                    onChange={(e) => setOldPwd(e.target.value)}
                  />
                </div>
                <div className="auth-field">
                  <label htmlFor="acc-new-pwd">新密码</label>
                  <input
                    id="acc-new-pwd"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder="至少 8 位，含字母与数字/符号"
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                  />
                </div>
                <div className="auth-field">
                  <label htmlFor="acc-confirm-pwd">确认新密码</label>
                  <input
                    id="acc-confirm-pwd"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button type="submit" className="btn primary" disabled={pwdBusy}>
                    {pwdBusy ? '提交中…' : '更新密码'}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      if (window.confirm('确认退出所有已登录设备？')) {
                        void logoutAll().then(() => navigate('/'))
                      }
                    }}
                  >
                    退出所有设备
                  </button>
                </div>
              </form>
            </section>
          </>
        )}
      </div>
    </div>
  )
}
