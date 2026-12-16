import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { authApi } from '../api'
import { useAuth } from '../auth'
import { SITE_NAME, usePageSeo } from '../lib/seo'
import '../components/auth.css'

export function AuthStandalonePage({ mode }: { mode: 'login' | 'register' | 'forgot' }) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { user, authConfig, login, register } = useAuth()
  const nextPath = searchParams.get('next') || '/me/favorites'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [nickname, setNickname] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [okMsg, setOkMsg] = useState('')

  useEffect(() => {
    if (user && mode !== 'forgot') {
      navigate(nextPath.startsWith('/') ? nextPath : '/me/favorites', { replace: true })
    }
  }, [user, mode, navigate, nextPath])

  const seo = useMemo(
    () => ({
      title: `${mode === 'register' ? '注册账号' : mode === 'forgot' ? '找回密码' : '登录账号'} · ${SITE_NAME}`,
      description: 'Lowb.cc 公开站用户认证页面。',
      canonicalPath: mode === 'register' ? '/register' : mode === 'forgot' ? '/forgot-password' : '/login',
      robots: 'noindex, nofollow',
    }),
    [mode],
  )
  usePageSeo(seo)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setError('')
    setOkMsg('')
    setBusy(true)
    try {
      if (mode === 'login') {
        await login(email.trim(), password)
        navigate(nextPath.startsWith('/') ? nextPath : '/me/favorites', { replace: true })
      } else if (mode === 'register') {
        const res = await register(email.trim(), password, nickname.trim())
        if ('requires_email_verify' in res && res.requires_email_verify) {
          setOkMsg(res.message)
        } else {
          navigate(nextPath.startsWith('/') ? nextPath : '/me/favorites', { replace: true })
        }
      } else {
        const res = await authApi.forgotPassword(email.trim())
        setOkMsg(res.message)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '请求失败，请稍后再试')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page-wrap">
      <div className="auth-page-card">
        <div className="submit-head">
          <div>
            <h2>
              {mode === 'login' ? '登录 Lowb.cc' : mode === 'register' ? '注册 Lowb.cc 账号' : '找回密码'}
            </h2>
            <p className="submit-sub">
              {mode === 'forgot'
                ? '输入注册邮箱获取 1 小时有效的重置链接'
                : '跨设备同步收藏夹、评论身份与后续采购服务'}
            </p>
          </div>
        </div>

        <div className="auth-body">
          {mode === 'register' && !authConfig.register_enabled ? (
            <div className="auth-alert err">当前暂未开放新用户注册。</div>
          ) : (
            <form onSubmit={onSubmit}>
              {error && <div className="auth-alert err">{error}</div>}
              {okMsg && <div className="auth-alert ok">{okMsg}</div>}

              <div className="auth-field">
                <label htmlFor="sp-email">邮箱地址</label>
                <input
                  id="sp-email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              {mode !== 'forgot' && (
                <div className="auth-field">
                  <label htmlFor="sp-pwd">
                    <span>密码</span>
                    {mode === 'login' && <Link to="/forgot-password">忘记密码？</Link>}
                  </label>
                  <input
                    id="sp-pwd"
                    type="password"
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    placeholder={mode === 'register' ? '至少 8 位，需含字母与数字/符号' : '请输入密码'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              )}

              {mode === 'register' && (
                <div className="auth-field">
                  <label htmlFor="sp-nick">昵称（可选）</label>
                  <input
                    id="sp-nick"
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
                  : mode === 'login'
                    ? '立即登录'
                    : mode === 'register'
                      ? '免费注册'
                      : '发送重置邮件'}
              </button>
            </form>
          )}

          <div className="auth-foot-links">
            {mode === 'login' && (
              <>
                <span>还没有账号？</span>
                <Link to="/register">去注册</Link>
              </>
            )}
            {mode === 'register' && (
              <>
                <span>已有账号？</span>
                <Link to="/login">去登录</Link>
              </>
            )}
            {mode === 'forgot' && (
              <>
                <Link to="/login">← 返回登录</Link>
                <Link to="/">回到首页</Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const token = (searchParams.get('token') || '').trim()
  const [newPwd, setNewPwd] = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [okMsg, setOkMsg] = useState('')

  const seo = useMemo(
    () => ({
      title: `重置密码 · ${SITE_NAME}`,
      canonicalPath: '/reset-password',
      robots: 'noindex, nofollow',
    }),
    [],
  )
  usePageSeo(seo)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!token) {
      setError('缺少重置令牌，请从邮件中的完整链接打开本页面')
      return
    }
    if (newPwd !== confirmPwd) {
      setError('两次输入的新密码不一致')
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await authApi.resetPassword(token, newPwd)
      setOkMsg(res.message)
      setNewPwd('')
      setConfirmPwd('')
    } catch (err) {
      setError(err instanceof Error ? err.message : '重置失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page-wrap">
      <div className="auth-page-card">
        <div className="submit-head">
          <div>
            <h2>设置新密码</h2>
            <p className="submit-sub">重置成功后，其余已登录设备将自动下线</p>
          </div>
        </div>
        <div className="auth-body">
          {error && <div className="auth-alert err">{error}</div>}
          {okMsg ? (
            <>
              <div className="auth-alert ok">{okMsg}</div>
              <Link to="/login" className="btn primary" style={{ width: '100%', justifyContent: 'center' }}>
                前往登录
              </Link>
            </>
          ) : (
            <form onSubmit={onSubmit}>
              <div className="auth-field">
                <label htmlFor="rp-new">新密码</label>
                <input
                  id="rp-new"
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
                <label htmlFor="rp-confirm">确认新密码</label>
                <input
                  id="rp-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  placeholder="再次输入新密码"
                  value={confirmPwd}
                  onChange={(e) => setConfirmPwd(e.target.value)}
                />
              </div>
              <button type="submit" className="auth-submit-btn" disabled={busy || !token}>
                {busy ? '提交中…' : '确认重置密码'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const token = (searchParams.get('token') || '').trim()
  const [status, setStatus] = useState<'loading' | 'ok' | 'err'>(() => (token ? 'loading' : 'err'))
  const [msg, setMsg] = useState(() => (token ? '正在验证你的邮箱…' : '缺少验证令牌，请检查邮件链接'))

  const seo = useMemo(
    () => ({
      title: `邮箱验证 · ${SITE_NAME}`,
      canonicalPath: '/verify-email',
      robots: 'noindex, nofollow',
    }),
    [],
  )
  usePageSeo(seo)

  useEffect(() => {
    if (!token) return
    authApi
      .verifyEmail(token)
      .then((res) => {
        setStatus('ok')
        setMsg(res.message || '邮箱验证成功')
      })
      .catch((err) => {
        setStatus('err')
        setMsg(err instanceof Error ? err.message : '验证失败或链接已过期')
      })
  }, [token])

  return (
    <div className="auth-page-wrap">
      <div className="auth-page-card">
        <div className="submit-head">
          <div>
            <h2>邮箱验证</h2>
          </div>
        </div>
        <div className="auth-body">
          <div className={`auth-alert ${status === 'err' ? 'err' : 'ok'}`}>{msg}</div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Link to="/login" className="btn primary" style={{ flex: 1, justifyContent: 'center' }}>
              前往登录
            </Link>
            <Link to="/" className="btn" style={{ flex: 1, justifyContent: 'center' }}>
              返回首页
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
