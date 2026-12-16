const BASE = '/api/v1/public'

const VISITOR_STORAGE_KEY = 'lowb_visitor_id'
const SNAP_OVERVIEW_KEY = 'lowb_snap_overview_v1'
const SNAP_CATALOG_KEY = 'lowb_snap_catalog_v1'
const SNAP_MAX_AGE_MS = 5 * 60 * 1000
const MEM_CACHE_TTL_MS = 30 * 1000

const memCache = new Map<string, { expiresAt: number; data: unknown }>()
const inFlight = new Map<string, Promise<unknown>>()

function readSessionSnapshot<T>(key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { savedAt?: number; data?: T }
    if (!parsed || typeof parsed.savedAt !== 'number' || parsed.data === undefined) return null
    if (Date.now() - parsed.savedAt > SNAP_MAX_AGE_MS) return null
    return parsed.data
  } catch {
    return null
  }
}

function writeSessionSnapshot(key: string, data: unknown): void {
  try {
    window.sessionStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data }))
  } catch {
    // 隐私模式或存储配额不足时静默降级
  }
}

function getJsonCached<T>(
  path: string,
  opts: { ttlMs?: number; sessionKey?: string } = {},
): Promise<T> {
  const ttlMs = opts.ttlMs ?? MEM_CACHE_TTL_MS
  const cached = memCache.get(path)
  if (cached && cached.expiresAt > Date.now()) {
    return Promise.resolve(cached.data as T)
  }
  const pending = inFlight.get(path)
  if (pending) {
    return pending as Promise<T>
  }
  const req = getJson<T>(path)
    .then((data) => {
      memCache.set(path, { expiresAt: Date.now() + ttlMs, data })
      if (opts.sessionKey) {
        writeSessionSnapshot(opts.sessionKey, data)
      }
      return data
    })
    .finally(() => {
      inFlight.delete(path)
    })
  inFlight.set(path, req)
  return req
}

export function getVisitorId(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY)
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`
    window.localStorage.setItem(VISITOR_STORAGE_KEY, generated)
    return generated
  } catch {
    return ''
  }
}

let _accessToken: string | null = null
let _refreshInFlight: Promise<string | null> | null = null
let _refreshHandler: (() => Promise<string | null>) | null = null

export function getPublicAccessToken(): string | null {
  return _accessToken
}

export function setPublicAccessToken(token: string | null): void {
  _accessToken = token
}

export function registerAuthRefreshHandler(fn: (() => Promise<string | null>) | null): void {
  _refreshHandler = fn
}

async function runSingleFlightRefresh(): Promise<string | null> {
  if (!_refreshHandler) return null
  if (_refreshInFlight) return _refreshInFlight
  _refreshInFlight = _refreshHandler().finally(() => {
    _refreshInFlight = null
  })
  return _refreshInFlight
}

async function extractErrorDetail(resp: Response): Promise<string> {
  let detail = `请求失败（HTTP ${resp.status}）`
  try {
    const data = await resp.json()
    if (data && typeof data.detail === 'string') detail = data.detail
  } catch {
    // ignore
  }
  return detail
}

async function getJson<T>(path: string, opts?: { sendAuth?: boolean }): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (opts?.sendAuth && _accessToken) {
    headers.Authorization = `Bearer ${_accessToken}`
  }
  const resp = await fetch(`${BASE}${path}`, { headers })
  if (!resp.ok) {
    throw new Error(await extractErrorDetail(resp))
  }
  return (await resp.json()) as T
}

async function postJson<T>(
  path: string,
  body: Record<string, unknown>,
  opts?: { keepalive?: boolean; sendAuth?: boolean },
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  }
  if (opts?.sendAuth && _accessToken) {
    headers.Authorization = `Bearer ${_accessToken}`
  }
  const resp = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    keepalive: opts?.keepalive,
  })
  if (!resp.ok) {
    throw new Error(await extractErrorDetail(resp))
  }
  return (await resp.json()) as T
}

async function authRequest<T>(
  path: string,
  init: RequestInit & { requireAuth?: boolean; retryOn401?: boolean } = {},
): Promise<T> {
  const { requireAuth = false, retryOn401 = requireAuth, ...fetchInit } = init
  const doFetch = async (token: string | null) => {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(fetchInit.body ? { 'Content-Type': 'application/json' } : {}),
      ...(fetchInit.headers as Record<string, string> | undefined),
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }
    return fetch(`${BASE}${path}`, {
      ...fetchInit,
      headers,
      credentials: 'include',
    })
  }

  let resp = await doFetch(_accessToken)
  if (resp.status === 401 && retryOn401) {
    const refreshed = await runSingleFlightRefresh()
    if (refreshed) {
      resp = await doFetch(refreshed)
    }
  }
  if (!resp.ok) {
    throw new Error(await extractErrorDetail(resp))
  }
  if (resp.status === 204) return {} as T
  return (await resp.json()) as T
}

export interface Paged<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

export interface PublicOverview {
  product_count: number
  in_stock_count: number
  shop_count: number
  relay_count: number
  relay_online_count: number
  supplier_count: number
  category_count: number
  changes_24h: number
  price_drops_24h: number
  restocks_24h: number
  sales_today?: number
  sales_7d?: number
  last_synced_at: string | null
  modules: Record<string, boolean>
}

export interface PublicCategory {
  code: string
  group: string
  name: string
  count: number
  in_stock_count: number
  min_price: number | null
  median_price: number | null
}

export interface PublicPlatformSummary {
  key: string
  name: string
  short_name: string
  description: string
  category_count: number
  product_count: number
  in_stock_count: number
}

export interface PublicBestOffer {
  product_id: string
  product_name: string
  entity_id: string
  shop_name: string
  price: number
  currency: string
  stock_count: number | null
  last_synced_at: string | null
}

export interface PublicTrendMiniPoint {
  stat_date: string
  min_price: number | null
  median_price: number | null
}

export interface PublicCatalogCategory {
  code: string
  group: string
  name: string
  platform_key: string
  count: number
  in_stock_count: number
  shop_count: number
  min_price: number | null
  warranty_min_price: number | null
  p25_price: number | null
  median_price: number | null
  trend_7d: PublicTrendMiniPoint[]
  trend_delta_pct: number | null
  top_deliveries: string[]
  best_offer: PublicBestOffer | null
}

export interface PublicCatalogResp {
  total_products: number
  total_in_stock: number
  total_categories: number
  platforms: PublicPlatformSummary[]
  categories: PublicCatalogCategory[]
}

export interface PublicFacetItem {
  value: string
  label: string
  count: number
}

export interface PublicFacetsResp {
  total: number
  in_stock_count: number
  warranty_count: number
  deliveries: PublicFacetItem[]
  tags: PublicFacetItem[]
}

export interface CategoryTrendPoint {
  stat_date: string
  product_count: number
  in_stock_count: number
  shop_count: number
  min_price: number | null
  p25_price: number | null
  median_price: number | null
  avg_price: number | null
}

export interface PublicProduct {
  id: string
  entity_id: string
  shop_name: string
  name: string
  product_url: string
  image_url: string
  description: string
  price: number
  market_price: number | null
  currency: string
  stock_count: number | null
  stock_status: 'available' | 'out_of_stock' | 'unknown'
  availability: 'active' | 'missing'
  category_group: string
  category_code: string
  category_name: string
  delivery_type: string
  attr_tags: string[]
  like_count?: number
  dislike_count?: number
  comment_count?: number
  first_seen_at: string
  last_synced_at: string
}

export interface PublicProductComment {
  id: number
  author_name: string
  sentiment: 'positive' | 'neutral' | 'negative'
  rating: number
  content: string
  status: string
  created_at: string
}

export interface PublicProductVoteResp {
  product_id: string
  like_count: number
  dislike_count: number
  user_vote: '' | 'like' | 'dislike'
}

export interface ProductHistoryPoint {
  id: number
  change_type: string
  old_price: number | null
  new_price: number | null
  price_delta_pct: number | null
  old_stock: number | null
  new_stock: number | null
  old_availability: string
  new_availability: string
  observed_at: string
}

export interface ProductDetailResp {
  product: PublicProduct
  user_vote?: '' | 'like' | 'dislike'
  shop: {
    id: string
    name: string
    url: string
    hostname: string
    platform: string
    tags: string[]
  }
  history: ProductHistoryPoint[]
  comments?: PublicProductComment[]
}

export interface PublicChangeEvent {
  id: number
  product_id: string
  product_name: string
  entity_id: string
  shop_name: string
  category_code: string
  category_name: string
  currency: string
  change_type: string
  old_price: number | null
  new_price: number | null
  price_delta_pct: number | null
  old_stock: number | null
  new_stock: number | null
  old_availability: string
  new_availability: string
  observed_at: string
}

export interface EntityDailyPoint {
  stat_date: string
  active_products: number
  in_stock_products: number
  min_price: number | null
  avg_price: number | null
  total_sales: number | null
  daily_sales: number
  est_stock_sold: number
  probe_total: number
  probe_ok: number
  uptime_pct: number | null
  avg_latency_ms: number
  mention_count: number
  unique_chats: number
}

export interface PublicShop {
  id: string
  name: string
  url: string
  hostname: string
  platform: string
  tags: string[]
  product_count: number
  in_stock_count: number
  min_price: number | null
  total_sales: number | null
  sales_today: number
  sales_7d: number
  sales_30d: number
  est_stock_sold_7d: number
  deposit_money: number | null
  matched_categories?: string[]
  last_synced_at: string | null
  first_seen_at: string
}

export interface PublicShopDetail {
  shop: PublicShop
  daily_stats: EntityDailyPoint[]
  products: PublicProduct[]
}

export interface PublicRelayCategory {
  key: string
  name: string
  short_name: string
  description: string
  count: number
}

export interface PublicRelaySystem {
  key: string
  name: string
  short_name: string
  description: string
  count: number
}

export interface PublicRelay {
  id: string
  name: string
  url: string
  hostname: string
  tags: string[]
  online: boolean | null
  http_status: number
  latency_ms: number
  register_enabled: boolean | null
  version: string
  system?: string
  system_label?: string
  uptime_30d_pct: number | null
  heartbeat_30d: EntityDailyPoint[]
  last_checked_at: string | null
  first_seen_at: string
}

export interface PublicRelaysResp extends Paged<PublicRelay> {
  total_all?: number
  categories?: PublicRelayCategory[]
  systems?: PublicRelaySystem[]
}

export interface PublicSupplier {
  id: string
  name: string
  url: string
  hostname: string
  platform: string
  tags: string[]
  contacts: {
    contact_type: string
    contact_value: string
    display_name: string
    relation: string
  }[]
  mention_count_30d: number
  first_seen_at: string
  last_seen_at: string
}

export interface PublicSupplierDetail {
  supplier: PublicSupplier
  daily_stats: EntityDailyPoint[]
}

export type SubmitEntityType = 'auto' | 'shop' | 'relay' | 'supplier'

export interface PublicSubmissionPayload {
  url: string
  entity_type?: SubmitEntityType
  name?: string
  contact_value?: string
  note?: string
}

export interface PublicSubmissionResp {
  result_status: 'published' | 'already_exists' | 'pending_review'
  message: string
  entity_id: string
  entity_type: 'shop' | 'relay' | 'supplier'
  entity_name: string
  canonical_url: string
  detail_path: string
  sync_queued: boolean
  stats: Record<string, unknown>
}

export const publicApi = {
  peekOverview(): PublicOverview | undefined {
    const cached = memCache.get('/overview')
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as PublicOverview
    }
    return readSessionSnapshot<PublicOverview>(SNAP_OVERVIEW_KEY) ?? undefined
  },
  peekCatalog(): PublicCatalogResp | null {
    const cached = memCache.get('/catalog')
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as PublicCatalogResp
    }
    return readSessionSnapshot<PublicCatalogResp>(SNAP_CATALOG_KEY)
  },
  overview(): Promise<PublicOverview> {
    return getJsonCached('/overview', { sessionKey: SNAP_OVERVIEW_KEY })
  },
  categories(): Promise<PublicCategory[]> {
    return getJsonCached('/categories')
  },
  catalog(params: {
    platform?: string
    q?: string
    delivery?: string
    stock?: string
  } = {}): Promise<PublicCatalogResp> {
    const sp = new URLSearchParams()
    if (params.platform) sp.set('platform', params.platform)
    if (params.q) sp.set('q', params.q)
    if (params.delivery) sp.set('delivery', params.delivery)
    if (params.stock) sp.set('stock', params.stock)
    const qs = sp.toString()
    return getJsonCached(qs ? `/catalog?${qs}` : '/catalog', {
      sessionKey: qs ? undefined : SNAP_CATALOG_KEY,
    })
  },
  facets(params: { platform?: string; category?: string } = {}): Promise<PublicFacetsResp> {
    const sp = new URLSearchParams()
    if (params.platform) sp.set('platform', params.platform)
    if (params.category) sp.set('category', params.category)
    const qs = sp.toString()
    return getJsonCached(qs ? `/facets?${qs}` : '/facets')
  },
  categoryTrend(code: string, days = 30): Promise<CategoryTrendPoint[]> {
    return getJson(`/categories/${encodeURIComponent(code)}/trend?days=${days}`)
  },
  products(params: {
    q?: string
    exclude_q?: string
    platform?: string
    category?: string
    delivery?: string
    tag?: string
    warranty?: boolean
    min_price?: string | number
    max_price?: string | number
    stock?: string
    shop_id?: string
    sort?: string
    page?: number
    page_size?: number
  }): Promise<Paged<PublicProduct>> {
    const sp = new URLSearchParams()
    if (params.q) sp.set('q', params.q)
    if (params.exclude_q) sp.set('exclude_q', params.exclude_q)
    if (params.platform) sp.set('platform', params.platform)
    if (params.category) sp.set('category', params.category)
    if (params.delivery) sp.set('delivery', params.delivery)
    if (params.tag) sp.set('tag', params.tag)
    if (params.warranty) sp.set('warranty', 'true')
    if (params.min_price !== undefined && params.min_price !== '') sp.set('min_price', String(params.min_price))
    if (params.max_price !== undefined && params.max_price !== '') sp.set('max_price', String(params.max_price))
    if (params.stock) sp.set('stock', params.stock)
    if (params.shop_id) sp.set('shop_id', params.shop_id)
    if (params.sort) sp.set('sort', params.sort)
    if (params.page) sp.set('page', String(params.page))
    if (params.page_size) sp.set('page_size', String(params.page_size))
    return getJson(`/products?${sp.toString()}`)
  },
  productDetail(productId: string, days = 90): Promise<ProductDetailResp> {
    const vid = getVisitorId()
    const qs = vid ? `days=${days}&visitor_id=${encodeURIComponent(vid)}` : `days=${days}`
    return getJson(`/products/${encodeURIComponent(productId)}?${qs}`, { sendAuth: true })
  },
  recordPageview(
    path: string,
    referrer = '',
  ): Promise<{ ok: boolean; deduped?: boolean; ignored?: string }> {
    const sw = typeof window !== 'undefined' ? window.screen?.width || window.innerWidth : undefined
    const vw = typeof window !== 'undefined' ? window.innerWidth : undefined
    return postJson(
      '/analytics/pageview',
      {
        path,
        referrer,
        visitor_id: getVisitorId(),
        screen_width: sw,
        viewport_width: vw,
      },
      { keepalive: true, sendAuth: true },
    )
  },
  recordProductEvent(
    productId: string,
    eventType: 'view' | 'outbound_click' | 'search_click',
    queryText = '',
  ): Promise<{ ok: boolean; deduped?: boolean }> {
    return postJson(
      `/products/${encodeURIComponent(productId)}/events`,
      {
        event_type: eventType,
        query_text: queryText,
        visitor_id: getVisitorId(),
      },
      { keepalive: true, sendAuth: true },
    )
  },
  voteProduct(
    productId: string,
    action: 'like' | 'dislike' | 'clear',
  ): Promise<PublicProductVoteResp> {
    return postJson(
      `/products/${encodeURIComponent(productId)}/vote`,
      {
        action,
        visitor_id: getVisitorId(),
      },
      { sendAuth: true },
    )
  },
  productComments(
    productId: string,
    page = 1,
    pageSize = 30,
  ): Promise<Paged<PublicProductComment>> {
    return getJson(
      `/products/${encodeURIComponent(productId)}/comments?page=${page}&page_size=${pageSize}`,
    )
  },
  createProductComment(
    productId: string,
    payload: {
      author_name?: string
      sentiment: 'positive' | 'neutral' | 'negative'
      rating: number
      content: string
    },
  ): Promise<PublicProductComment> {
    return postJson(
      `/products/${encodeURIComponent(productId)}/comments`,
      {
        ...payload,
        visitor_id: getVisitorId(),
      },
      { sendAuth: true },
    )
  },
  changes(params: { kind?: string; category?: string; limit?: number } = {}): Promise<PublicChangeEvent[]> {
    const sp = new URLSearchParams()
    if (params.kind) sp.set('kind', params.kind)
    if (params.category) sp.set('category', params.category)
    if (params.limit) sp.set('limit', String(params.limit))
    return getJson(`/changes?${sp.toString()}`)
  },
  shops(params: {
    q?: string
    platform?: string
    category?: string
    stock?: string
    sort?: string
    page?: number
    page_size?: number
  } = {}): Promise<Paged<PublicShop>> {
    const sp = new URLSearchParams()
    if (params.q) sp.set('q', params.q)
    if (params.platform) sp.set('platform', params.platform)
    if (params.category) sp.set('category', params.category)
    if (params.stock) sp.set('stock', params.stock)
    if (params.sort) sp.set('sort', params.sort)
    if (params.page) sp.set('page', String(params.page))
    if (params.page_size) sp.set('page_size', String(params.page_size))
    return getJson(`/shops?${sp.toString()}`)
  },
  shopDetail(id: string, days = 30): Promise<PublicShopDetail> {
    return getJson(`/shops/${encodeURIComponent(id)}?days=${days}`)
  },
  relays(params: {
    q?: string
    tag?: string
    category?: string
    system?: string
    sort?: string
    online_only?: boolean
    page?: number
    page_size?: number
  } = {}): Promise<PublicRelaysResp> {
    const sp = new URLSearchParams()
    if (params.q) sp.set('q', params.q)
    if (params.tag) sp.set('tag', params.tag)
    if (params.category) sp.set('category', params.category)
    if (params.system) sp.set('system', params.system)
    if (params.sort && params.sort !== 'default') sp.set('sort', params.sort)
    if (params.online_only) sp.set('online_only', 'true')
    if (params.page) sp.set('page', String(params.page))
    if (params.page_size) sp.set('page_size', String(params.page_size))
    return getJson(`/relays?${sp.toString()}`)
  },
  relayDetail(id: string, days = 30): Promise<PublicRelay> {
    return getJson(`/relays/${encodeURIComponent(id)}?days=${days}`)
  },
  suppliers(params: {
    q?: string
    platform?: string
    page?: number
    page_size?: number
  } = {}): Promise<Paged<PublicSupplier>> {
    const sp = new URLSearchParams()
    if (params.q) sp.set('q', params.q)
    if (params.platform) sp.set('platform', params.platform)
    if (params.page) sp.set('page', String(params.page))
    if (params.page_size) sp.set('page_size', String(params.page_size))
    return getJson(`/suppliers?${sp.toString()}`)
  },
  supplierDetail(id: string, days = 30): Promise<PublicSupplierDetail> {
    return getJson(`/suppliers/${encodeURIComponent(id)}?days=${days}`)
  },
  submitEntity(payload: PublicSubmissionPayload): Promise<PublicSubmissionResp> {
    return postJson('/submissions', {
      url: payload.url,
      entity_type: payload.entity_type ?? 'auto',
      name: payload.name ?? '',
      contact_value: payload.contact_value ?? '',
      note: payload.note ?? '',
      visitor_id: getVisitorId(),
    })
  },
  invalidateSummaryCache(): void {
    memCache.clear()
    try {
      window.sessionStorage.removeItem(SNAP_OVERVIEW_KEY)
      window.sessionStorage.removeItem(SNAP_CATALOG_KEY)
    } catch {
      // ignore
    }
  },
}

// ---------------------------------------------------------------- 公开站用户认证与收藏 API

export type FavoriteTargetType = 'product' | 'shop' | 'relay' | 'supplier'

export interface PublicAuthConfig {
  register_enabled: boolean
  require_email_verify: boolean
  favorite_limit: number
}

export interface PublicUser {
  id: number
  uid: string
  email: string
  nickname: string
  status: string
  plan: string
  email_verified: boolean
  last_login_at: string | null
  created_at: string
}

export interface PublicAuthTokenResp {
  access_token: string
  token_type: string
  expires_in: number
  user: PublicUser
}

export interface PublicRegisterPendingResp {
  ok: boolean
  requires_email_verify: true
  message: string
}

export type PublicRegisterResp = PublicAuthTokenResp | PublicRegisterPendingResp

export interface PublicFavoriteCounts {
  product: number
  shop: number
  relay: number
  supplier: number
  total: number
}

export interface PublicMeResp {
  user: PublicUser
  favorites_count: PublicFavoriteCounts
}

export interface PublicFavoriteItem {
  id: number
  target_type: FavoriteTargetType
  target_id: string
  note: string
  created_at: string
  unavailable: boolean
  title: string
  subtitle: string
  url: string
  detail_path: string
  price: number | null
  currency: string
  stock_count: number | null
  stock_status: string
  availability: string
  category_name: string
  online: boolean | null
  latency_ms: number | null
  product_count: number | null
  in_stock_count: number | null
  extra: Record<string, unknown>
}

export interface PublicFavoritePaged {
  items: PublicFavoriteItem[]
  total: number
  page: number
  page_size: number
  total_pages: number
  counts: PublicFavoriteCounts
}

export const authApi = {
  config(): Promise<PublicAuthConfig> {
    return authRequest('/auth/config', { method: 'GET' })
  },
  register(payload: {
    email: string
    password: string
    nickname?: string
  }): Promise<PublicRegisterResp> {
    return authRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: payload.email,
        password: payload.password,
        nickname: payload.nickname ?? '',
        visitor_id: getVisitorId(),
      }),
    })
  },
  login(payload: { email: string; password: string }): Promise<PublicAuthTokenResp> {
    return authRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: payload.email,
        password: payload.password,
        visitor_id: getVisitorId(),
      }),
    })
  },
  refresh(): Promise<PublicAuthTokenResp> {
    return authRequest('/auth/refresh', { method: 'POST' })
  },
  logout(): Promise<{ ok: boolean; message: string }> {
    return authRequest('/auth/logout', { method: 'POST' })
  },
  logoutAll(): Promise<{ ok: boolean; message: string }> {
    return authRequest('/auth/logout-all', { method: 'POST', requireAuth: true })
  },
  forgotPassword(email: string): Promise<{ ok: boolean; message: string }> {
    return authRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },
  resetPassword(token: string, newPassword: string): Promise<{ ok: boolean; message: string }> {
    return authRequest('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, new_password: newPassword }),
    })
  },
  verifyEmail(token: string): Promise<{ ok: boolean; message: string }> {
    return authRequest('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
  },
  resendVerify(email = ''): Promise<{ ok: boolean; message: string }> {
    return authRequest('/auth/resend-verify', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },
}

export const meApi = {
  get(): Promise<PublicMeResp> {
    return authRequest('/me', { method: 'GET', requireAuth: true })
  },
  updateProfile(nickname: string): Promise<PublicMeResp> {
    return authRequest('/me', {
      method: 'PATCH',
      requireAuth: true,
      body: JSON.stringify({ nickname }),
    })
  },
  changePassword(oldPassword: string, newPassword: string): Promise<PublicAuthTokenResp> {
    return authRequest('/me/change-password', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
    })
  },
  favorites(params: {
    type?: 'all' | FavoriteTargetType
    page?: number
    page_size?: number
  } = {}): Promise<PublicFavoritePaged> {
    const sp = new URLSearchParams()
    if (params.type && params.type !== 'all') sp.set('type', params.type)
    if (params.page) sp.set('page', String(params.page))
    if (params.page_size) sp.set('page_size', String(params.page_size))
    const qs = sp.toString()
    return authRequest(qs ? `/me/favorites?${qs}` : '/me/favorites', {
      method: 'GET',
      requireAuth: true,
    })
  },
  addFavorite(
    targetType: FavoriteTargetType,
    targetId: string,
    note = '',
  ): Promise<PublicFavoriteItem> {
    return authRequest('/me/favorites', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ target_type: targetType, target_id: targetId, note }),
    })
  },
  updateFavoriteNote(
    targetType: FavoriteTargetType,
    targetId: string,
    note: string,
  ): Promise<PublicFavoriteItem> {
    return authRequest(
      `/me/favorites/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}`,
      {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({ note }),
      },
    )
  },
  removeFavorite(
    targetType: FavoriteTargetType,
    targetId: string,
  ): Promise<{ ok: boolean; message: string }> {
    return authRequest(
      `/me/favorites/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}`,
      {
        method: 'DELETE',
        requireAuth: true,
      },
    )
  },
  checkFavorites(
    items: { target_type: FavoriteTargetType; target_id: string }[],
  ): Promise<{ favorited: string[] }> {
    return authRequest('/me/favorites/check', {
      method: 'POST',
      requireAuth: true,
      body: JSON.stringify({ items }),
    })
  },
}

export function formatPrice(price: number | null | undefined, currency = 'CNY'): string {
  if (price === null || price === undefined) return '—'
  const sym = currency.toUpperCase() === 'USD' ? '$' : '¥'
  return `${sym}${price.toFixed(2)}`
}

export function formatTime(val: string | null | undefined): string {
  if (!val) return '—'
  const normalized = /([zZ]|[+-]\d{2}:?\d{2})$/.test(val) ? val : `${val}Z`
  const d = new Date(normalized)
  if (Number.isNaN(d.getTime())) return val
  return d.toLocaleString('zh-CN', { hour12: false })
}

export function formatRelativeTime(val: string | null | undefined): string {
  if (!val) return '—'
  const normalized = /([zZ]|[+-]\d{2}:?\d{2})$/.test(val) ? val : `${val}Z`
  const d = new Date(normalized)
  if (Number.isNaN(d.getTime())) return val
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000)
  if (diffSec < 60) return '刚刚'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin} 分钟前`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour} 小时前`
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay < 30) return `${diffDay} 天前`
  return d.toLocaleDateString('zh-CN')
}
