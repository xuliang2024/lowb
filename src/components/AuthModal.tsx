import { useEffect, useState } from 'react'
import { authApi } from '../api'
import { useAuth } from '../auth'
import './auth.css'

export function AuthModal() {
  const {
    modalOpen,
    modalMode,
    modalReason,
    authConfig,
    closeAuthModal,
    setModalMode,
    login,
    register,
  } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [nickname, setNickname] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [okMsg, setOkMsg] = useState('')

  useEffect(() => {
    if (!modalOpen) return
    setError('')
    setOkMsg('')
  }, [modalOpen, modalMode])

  useEffect(() => {
    if (!modalOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modalOpen, closeAuthModal])

  if (!modalOpen) return null

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setError('')
    setOkMsg('')
    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setError('请输入邮箱地址')
      return
    }
    setBusy(true)
    try {
      if (modalMode === 'login') {
        await login(trimmedEmail, password)
        setPassword('')
      } else if (modalMode === 'register') {
        const res = await register(trimmedEmail, password, nickname.trim())
        setPassword('')
        if ('requires_email_verify' in res && res.requires_email_verify) {
          setOkMsg(res.message)
        }
      } else {
        const res = await authApi.forgotPassword(trimmedEmail)
        setOkMsg(res.message)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请稍后重试')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="submit-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={modalMode === 'register' ? '注册账号' : modalMode === 'forgot' ? '找回密码' : '登录账号'}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAuthModal()
      }}
    >
      <div className="auth-dialog">
        <div className="submit-head">
          <div>
            <h2>
              {modalMode === 'login'
                ? '登录 Lowb.cc'
                : modalMode === 'register'
                  ? '创建 Lowb.cc 账号'
                  : '重置登录密码'}
            </h2>
            <p className="submit-sub">
              {modalMode === 'forgot'
                ? '输入注册邮箱，我们将发送密码重置链接'
                : '同步收藏夹、评论身份与后续采购服务'}
            </p>
          </div>
          <button type="button" className="submit-close" aria-label="关闭" onClick={closeAuthModal}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="auth-body">
          {modalMode !== 'forgot' && (
            <div className="auth-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={modalMode === 'login'}
                className={`auth-tab${modalMode === 'login' ? ' active' : ''}`}
                onClick={() => setModalMode('login')}
              >
                登录
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={modalMode === 'register'}
                className={`auth-tab${modalMode === 'register' ? ' active' : ''}`}
                onClick={() => setModalMode('register')}
              >
                注册
              </button>
            </div>
          )}

          {modalReason && modalMode !== 'forgot' && (
            <div className="auth-reason-banner">{modalReason}</div>
          )}

          {modalMode === 'register' && !authConfig.register_enabled ? (
            <div className="auth-alert err">当前暂未开放新用户注册，请稍后再试。</div>
          ) : (
            <form onSubmit={onSubmit}>
              {error && <div className="auth-alert err">{error}</div>}
              {okMsg && <div className="auth-alert ok">{okMsg}</div>}

              <div className="auth-field">
                <label htmlFor="auth-modal-email">邮箱地址</label>
                <input
                  id="auth-modal-email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              {modalMode !== 'forgot' && (
                <div className="auth-field">
                  <label htmlFor="auth-modal-pwd">
                    <span>密码</span>
                    {modalMode === 'login' && (
                      <button
                        type="button"
                        className="auth-link-btn"
                        onClick={() => setModalMode('forgot')}
                      >
                        忘记密码？
                      </button>
                    )}
                  </label>
                  <input
                    id="auth-modal-pwd"
                    type="password"
                    autoComplete={modalMode === 'register' ? 'new-password' : 'current-password'}
                    required
                    minLength={modalMode === 'register' ? 8 : 1}
                    placeholder={modalMode === 'register' ? '至少 8 位，需含字母与数字/符号' : '请输入登录密码'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              )}

              {modalMode === 'register' && (
                <div className="auth-field">
                  <label htmlFor="auth-modal-nick">
                    <span>昵称（可选）</span>
                  </label>
                  <input
                    id="auth-modal-nick"
                    type="text"
                    maxLength={64}
                    placeholder="留空默认使用邮箱前缀"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                  />
                </div>
              )}

              <button type="submit" className="auth-submit-btn" disabled={busy}>
                {busy
                  ? '提交中…'
                  : modalMode === 'login'
                    ? '立即登录'
                    : modalMode === 'register'
                      ? '免费注册并登录'
                      : '发送重置邮件'}
              </button>
            </form>
          )}

          {modalMode === 'forgot' && (
            <div className="auth-foot-links">
              <button type="button" className="auth-link-btn" onClick={() => setModalMode('login')}>
                ← 返回登录
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
