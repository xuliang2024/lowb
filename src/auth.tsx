import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  authApi,
  meApi,
  registerAuthRefreshHandler,
  setPublicAccessToken,
} from './api'
import type {
  FavoriteTargetType,
  PublicAuthConfig,
  PublicAuthTokenResp,
  PublicFavoriteCounts,
  PublicRegisterResp,
  PublicUser,
} from './api'

const AUTH_HINT_KEY = 'lowb_auth_hint'
const EMPTY_COUNTS: PublicFavoriteCounts = {
  product: 0,
  shop: 0,
  relay: 0,
  supplier: 0,
  total: 0,
}

export type AuthModalMode = 'login' | 'register' | 'forgot'

export interface OpenAuthModalOptions {
  reason?: string
  onSuccess?: () => void | Promise<void>
}

export function favoriteKey(type: FavoriteTargetType, id: string): string {
  return `${type}:${id}`
}

function readAuthHint(): boolean {
  try {
    return window.localStorage.getItem(AUTH_HINT_KEY) === '1'
  } catch {
    return false
  }
}

function writeAuthHint(active: boolean): void {
  try {
    if (active) window.localStorage.setItem(AUTH_HINT_KEY, '1')
    else window.localStorage.removeItem(AUTH_HINT_KEY)
  } catch {
    // 隐私模式静默忽略
  }
}

interface AuthContextValue {
  user: PublicUser | null
  authReady: boolean
  authConfig: PublicAuthConfig
  favoritesCount: PublicFavoriteCounts
  modalOpen: boolean
  modalMode: AuthModalMode
  modalReason: string
  openAuthModal: (mode?: AuthModalMode, opts?: OpenAuthModalOptions) => void
  closeAuthModal: () => void
  setModalMode: (mode: AuthModalMode) => void
  login: (email: string, password: string) => Promise<PublicUser>
  register: (email: string, password: string, nickname?: string) => Promise<PublicRegisterResp>
  logout: () => Promise<void>
  logoutAll: () => Promise<void>
  refreshProfile: () => Promise<void>
  applySession: (resp: PublicAuthTokenResp) => void
  isFavorited: (type: FavoriteTargetType, id: string) => boolean
  ensureFavoritesChecked: (items: { target_type: FavoriteTargetType; target_id: string }[]) => void
  toggleFavorite: (type: FavoriteTargetType, id: string) => Promise<boolean>
  markFavoriteLocal: (type: FavoriteTargetType, id: string, active: boolean) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null)
  const [authReady, setAuthReady] = useState<boolean>(() => !readAuthHint())
  const [authConfig, setAuthConfig] = useState<PublicAuthConfig>({
    register_enabled: true,
    require_email_verify: false,
    favorite_limit: 500,
  })
  const [favoritesCount, setFavoritesCount] = useState<PublicFavoriteCounts>(EMPTY_COUNTS)
  const [favSet, setFavSet] = useState<Set<string>>(() => new Set())
  const checkedRef = useRef<Set<string>>(new Set())
  const batchQueueRef = useRef<Map<string, { target_type: FavoriteTargetType; target_id: string }>>(
    new Map(),
  )
  const batchTimerRef = useRef<number | null>(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<AuthModalMode>('login')
  const [modalReason, setModalReason] = useState('')
  const pendingActionRef = useRef<(() => void | Promise<void>) | null>(null)

  const clearSessionState = useCallback(() => {
    setPublicAccessToken(null)
    writeAuthHint(false)
    setUser(null)
    setFavoritesCount(EMPTY_COUNTS)
    setFavSet(new Set())
    checkedRef.current = new Set()
    batchQueueRef.current.clear()
    if (batchTimerRef.current !== null) {
      window.clearTimeout(batchTimerRef.current)
      batchTimerRef.current = null
    }
  }, [])

  const refreshProfile = useCallback(async () => {
    try {
      const me = await meApi.get()
      setUser(me.user)
      setFavoritesCount(me.favorites_count)
    } catch {
      // 忽略偶发刷新失败
    }
  }, [])

  const applySession = useCallback(
    (resp: PublicAuthTokenResp) => {
      setPublicAccessToken(resp.access_token)
      writeAuthHint(true)
      setUser(resp.user)
      checkedRef.current = new Set()
      void refreshProfile()
    },
    [refreshProfile],
  )

  // 注册单飞 401 刷新回调，供 api.ts 自动重放使用
  useEffect(() => {
    registerAuthRefreshHandler(async () => {
      try {
        const res = await authApi.refresh()
        setPublicAccessToken(res.access_token)
        writeAuthHint(true)
        setUser(res.user)
        return res.access_token
      } catch {
        clearSessionState()
        return null
      }
    })
    return () => registerAuthRefreshHandler(null)
  }, [clearSessionState])

  // 挂载时拉取注册配置，且仅当存在会话标志位时静默恢复会话（普通游客零 401 噪音）
  useEffect(() => {
    authApi
      .config()
      .then(setAuthConfig)
      .catch(() => undefined)

    if (!readAuthHint()) {
      setAuthReady(true)
      return
    }
    authApi
      .refresh()
      .then((res) => {
        applySession(res)
      })
      .catch(() => {
        clearSessionState()
      })
      .finally(() => {
        setAuthReady(true)
      })
  }, [applySession, clearSessionState])

  const openAuthModal = useCallback((mode: AuthModalMode = 'login', opts?: OpenAuthModalOptions) => {
    setModalMode(mode)
    setModalReason(opts?.reason || '')
    pendingActionRef.current = opts?.onSuccess ?? null
    setModalOpen(true)
  }, [])

  const closeAuthModal = useCallback(() => {
    setModalOpen(false)
    setModalReason('')
    pendingActionRef.current = null
  }, [])

  const runPendingAction = useCallback(() => {
    const fn = pendingActionRef.current
    pendingActionRef.current = null
    setModalOpen(false)
    setModalReason('')
    if (fn) {
      Promise.resolve(fn()).catch(() => undefined)
    }
  }, [])

  const login = useCallback(
    async (email: string, password: string): Promise<PublicUser> => {
      const res = await authApi.login({ email, password })
      applySession(res)
      runPendingAction()
      return res.user
    },
    [applySession, runPendingAction],
  )

  const register = useCallback(
    async (email: string, password: string, nickname = ''): Promise<PublicRegisterResp> => {
      const res = await authApi.register({ email, password, nickname })
      if ('access_token' in res && res.access_token) {
        applySession(res)
        runPendingAction()
      }
      return res
    },
    [applySession, runPendingAction],
  )

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } finally {
      clearSessionState()
    }
  }, [clearSessionState])

  const logoutAll = useCallback(async () => {
    try {
      await authApi.logoutAll()
    } finally {
      clearSessionState()
    }
  }, [clearSessionState])

  const isFavorited = useCallback(
    (type: FavoriteTargetType, id: string): boolean => {
      return favSet.has(favoriteKey(type, id))
    },
    [favSet],
  )

  const markFavoriteLocal = useCallback((type: FavoriteTargetType, id: string, active: boolean) => {
    const key = favoriteKey(type, id)
    checkedRef.current.add(key)
    setFavSet((prev) => {
      const existed = prev.has(key)
      if (existed === active) return prev
      const next = new Set(prev)
      if (active) next.add(key)
      else next.delete(key)
      return next
    })
    setFavoritesCount((prev) => {
      const delta = active ? 1 : -1
      const nextTypeVal = Math.max(0, prev[type] + delta)
      return {
        ...prev,
        [type]: nextTypeVal,
        total: Math.max(0, prev.total + delta),
      }
    })
  }, [])

  const flushFavoritesBatch = useCallback(() => {
    batchTimerRef.current = null
    if (!user || batchQueueRef.current.size === 0) {
      batchQueueRef.current.clear()
      return
    }
    const batch = Array.from(batchQueueRef.current.values()).slice(0, 100)
    batchQueueRef.current.clear()
    meApi
      .checkFavorites(batch)
      .then((res) => {
        if (res.favorited.length === 0) return
        setFavSet((prev) => {
          const next = new Set(prev)
          for (const k of res.favorited) next.add(k)
          return next
        })
      })
      .catch(() => {
        for (const item of batch) {
          checkedRef.current.delete(favoriteKey(item.target_type, item.target_id))
        }
      })
  }, [user])

  const ensureFavoritesChecked = useCallback(
    (items: { target_type: FavoriteTargetType; target_id: string }[]) => {
      if (!user || items.length === 0) return
      let added = false
      for (const item of items) {
        const key = favoriteKey(item.target_type, item.target_id)
        if (!checkedRef.current.has(key)) {
          checkedRef.current.add(key)
          batchQueueRef.current.set(key, item)
          added = true
        }
      }
      if (added && batchTimerRef.current === null) {
        batchTimerRef.current = window.setTimeout(flushFavoritesBatch, 30)
      }
    },
    [user, flushFavoritesBatch],
  )

  const toggleFavorite = useCallback(
    async (type: FavoriteTargetType, id: string): Promise<boolean> => {
      if (!user) {
        return new Promise<boolean>((resolve) => {
          openAuthModal('login', {
            reason: '登录后即可跨设备同步你的收藏列表',
            onSuccess: async () => {
              try {
                await meApi.addFavorite(type, id)
                markFavoriteLocal(type, id, true)
                resolve(true)
              } catch {
                resolve(false)
              }
            },
          })
        })
      }

      const key = favoriteKey(type, id)
      const currently = favSet.has(key)
      markFavoriteLocal(type, id, !currently)
      try {
        if (currently) {
          await meApi.removeFavorite(type, id)
          return false
        }
        await meApi.addFavorite(type, id)
        return true
      } catch (err) {
        // 请求失败回滚乐观更新
        markFavoriteLocal(type, id, currently)
        throw err
      }
    },
    [favSet, markFavoriteLocal, openAuthModal, user],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      authConfig,
      favoritesCount,
      modalOpen,
      modalMode,
      modalReason,
      openAuthModal,
      closeAuthModal,
      setModalMode,
      login,
      register,
      logout,
      logoutAll,
      refreshProfile,
      applySession,
      isFavorited,
      ensureFavoritesChecked,
      toggleFavorite,
      markFavoriteLocal,
    }),
    [
      user,
      authReady,
      authConfig,
      favoritesCount,
      modalOpen,
      modalMode,
      modalReason,
      openAuthModal,
      closeAuthModal,
      login,
      register,
      logout,
      logoutAll,
      refreshProfile,
      applySession,
      isFavorited,
      ensureFavoritesChecked,
      toggleFavorite,
      markFavoriteLocal,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth 必须在 AuthProvider 内使用')
  return ctx
}
