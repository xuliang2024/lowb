import type {
  Paged,
  PublicAuthConfig,
  PublicCatalogCategory,
  PublicCatalogResp,
  PublicCategory,
  PublicFacetsResp,
  PublicOverview,
  PublicPlatformSummary,
  PublicProduct,
  PublicRelayCategory,
  PublicRelaySystem,
  PublicRelaysResp,
} from '../api'
import {
  DEMO_CATEGORY_DEFS,
  DEMO_CHANGES,
  DEMO_PLATFORMS,
  DEMO_PRODUCTS,
  DEMO_RELAYS,
  DEMO_SHOPS,
  DEMO_SUPPLIERS,
  buildDemoCategoryTrend,
  buildDemoComments,
  buildDemoEntityDailyStats,
  buildDemoProductHistory,
} from './data'
import { IS_DEMO_MODE } from './mode'

const DELIVERY_LABELS: Record<string, string> = {
  finished_account: '成品号',
  recharge: '代充 / 直充',
  cdk: 'CDK / 卡密',
  shared: '拼车 / 车位',
}

function jsonResp(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

function paginate<T>(all: T[], page: number, pageSize: number): Paged<T> {
  const safeSize = Math.max(1, Math.min(100, pageSize || 24))
  const total = all.length
  const totalPages = Math.max(1, Math.ceil(total / safeSize))
  const safePage = Math.max(1, Math.min(totalPages, page || 1))
  const start = (safePage - 1) * safeSize
  return {
    items: all.slice(start, start + safeSize),
    total,
    page: safePage,
    page_size: safeSize,
    total_pages: totalPages,
  }
}

function matchProducts(sp: URLSearchParams): PublicProduct[] {
  const q = (sp.get('q') || '').trim().toLowerCase()
  const excludeQ = (sp.get('exclude_q') || '').trim().toLowerCase()
  const platform = (sp.get('platform') || '').trim()
  const category = (sp.get('category') || '').trim()
  const delivery = (sp.get('delivery') || '').trim()
  const tag = (sp.get('tag') || '').trim()
  const warranty = sp.get('warranty') === 'true'
  const minPrice = sp.get('min_price') ? Number(sp.get('min_price')) : null
  const maxPrice = sp.get('max_price') ? Number(sp.get('max_price')) : null
  const stock = (sp.get('stock') || '').trim()
  const shopId = (sp.get('shop_id') || '').trim()

  const platformCodes = platform
    ? new Set(DEMO_CATEGORY_DEFS.filter((c) => c.platform_key === platform).map((c) => c.code))
    : null

  const excludeTokens = excludeQ ? excludeQ.split(/\s+/).filter(Boolean) : []

  let list = DEMO_PRODUCTS.filter((p) => {
    if (platformCodes && !platformCodes.has(p.category_code)) return false
    if (category && p.category_code !== category) return false
    if (delivery && p.delivery_type !== delivery) return false
    if (tag && !p.attr_tags.includes(tag)) return false
    if (warranty && !p.attr_tags.includes('质保')) return false
    if (shopId && p.entity_id !== shopId) return false
    if (stock === 'in_stock' && p.stock_status !== 'available') return false
    if (stock === 'out_of_stock' && p.stock_status !== 'out_of_stock') return false
    if (stock === 'unknown' && p.stock_status !== 'unknown') return false
    if (minPrice !== null && !Number.isNaN(minPrice) && p.price < minPrice) return false
    if (maxPrice !== null && !Number.isNaN(maxPrice) && p.price > maxPrice) return false
    if (q) {
      const hay = `${p.name} ${p.shop_name} ${p.category_name} ${p.attr_tags.join(' ')}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    if (excludeTokens.length > 0) {
      const hay = `${p.name} ${p.description} ${p.attr_tags.join(' ')}`.toLowerCase()
      if (excludeTokens.some((tok) => hay.includes(tok))) return false
    }
    return true
  })

  const sort = sp.get('sort') || 'score_desc'
  list = [...list].sort((a, b) => {
    if (sort === 'price_asc') return a.price - b.price
    if (sort === 'price_desc') return b.price - a.price
    if (sort === 'in_stock_price_asc') {
      const sa = a.stock_status === 'available' ? 0 : 1
      const sb = b.stock_status === 'available' ? 0 : 1
      return sa !== sb ? sa - sb : a.price - b.price
    }
    if (sort === 'name_asc') return a.name.localeCompare(b.name, 'zh-CN')
    if (sort === 'synced_desc') return b.last_synced_at.localeCompare(a.last_synced_at)
    return (b.like_count ?? 0) - (a.like_count ?? 0)
  })
  return list
}

function buildCatalog(sp: URLSearchParams): PublicCatalogResp {
  const platformFilter = (sp.get('platform') || '').trim()
  const q = (sp.get('q') || '').trim().toLowerCase()
  const delivery = (sp.get('delivery') || '').trim()
  const stock = (sp.get('stock') || '').trim()

  const allCategories: PublicCatalogCategory[] = DEMO_CATEGORY_DEFS.map((def) => {
    let prods = DEMO_PRODUCTS.filter((p) => p.category_code === def.code)
    if (delivery) prods = prods.filter((p) => p.delivery_type === delivery)
    const inStock = prods.filter((p) => p.stock_status === 'available')
    const priced = (inStock.length > 0 ? inStock : prods).map((p) => p.price).sort((a, b) => a - b)
    const warrantyPriced = inStock.filter((p) => p.attr_tags.includes('质保')).map((p) => p.price).sort((a, b) => a - b)
    const best = [...inStock].sort((a, b) => a.price - b.price)[0] ?? prods[0] ?? null
    const shopCount = new Set(prods.map((p) => p.entity_id)).size
    const topDeliveries = Array.from(new Set(prods.map((p) => DELIVERY_LABELS[p.delivery_type] ?? p.delivery_type)))
    const trend = buildDemoCategoryTrend(def, 7).map((pt) => ({
      stat_date: pt.stat_date,
      min_price: pt.min_price,
      median_price: pt.median_price,
    }))
    return {
      code: def.code,
      group: def.group,
      name: def.name,
      platform_key: def.platform_key,
      count: prods.length,
      in_stock_count: inStock.length,
      shop_count: shopCount,
      min_price: priced[0] ?? def.base_min,
      warranty_min_price: warrantyPriced[0] ?? null,
      p25_price: priced[0] ?? def.base_min,
      median_price: priced[Math.floor(priced.length / 2)] ?? def.base_median,
      trend_7d: trend,
      trend_delta_pct: def.delta_pct,
      top_deliveries: topDeliveries,
      best_offer: best
        ? {
            product_id: best.id,
            product_name: best.name,
            entity_id: best.entity_id,
            shop_name: best.shop_name,
            price: best.price,
            currency: best.currency,
            stock_count: best.stock_count,
            last_synced_at: best.last_synced_at,
          }
        : null,
    }
  })

  const platforms: PublicPlatformSummary[] = DEMO_PLATFORMS.map((p) => {
    const cats = allCategories.filter((c) => c.platform_key === p.key)
    return {
      ...p,
      category_count: cats.length,
      product_count: cats.reduce((acc, c) => acc + c.count, 0),
      in_stock_count: cats.reduce((acc, c) => acc + c.in_stock_count, 0),
    }
  })

  const filtered = allCategories.filter((c) => {
    if (platformFilter && c.platform_key !== platformFilter) return false
    if (delivery && c.count === 0) return false
    if (stock === 'in_stock' && c.in_stock_count === 0) return false
    if (stock === 'out_of_stock' && c.in_stock_count > 0) return false
    if (q && !`${c.name} ${c.code} ${c.group}`.toLowerCase().includes(q)) return false
    return true
  })

  return {
    total_products: DEMO_PRODUCTS.length,
    total_in_stock: DEMO_PRODUCTS.filter((p) => p.stock_status === 'available').length,
    total_categories: DEMO_CATEGORY_DEFS.length,
    platforms,
    categories: filtered,
  }
}

function buildFacets(sp: URLSearchParams): PublicFacetsResp {
  const prods = matchProducts(sp)
  const deliveryMap = new Map<string, number>()
  const tagMap = new Map<string, number>()
  for (const p of prods) {
    deliveryMap.set(p.delivery_type, (deliveryMap.get(p.delivery_type) ?? 0) + 1)
    for (const t of p.attr_tags) {
      tagMap.set(t, (tagMap.get(t) ?? 0) + 1)
    }
  }
  return {
    total: prods.length,
    in_stock_count: prods.filter((p) => p.stock_status === 'available').length,
    warranty_count: prods.filter((p) => p.attr_tags.includes('质保')).length,
    deliveries: Array.from(deliveryMap.entries()).map(([value, count]) => ({
      value,
      label: DELIVERY_LABELS[value] ?? value,
      count,
    })),
    tags: Array.from(tagMap.entries())
      .map(([value, count]) => ({ value, label: value, count }))
      .sort((a, b) => b.count - a.count),
  }
}

function buildRelays(sp: URLSearchParams): PublicRelaysResp {
  const q = (sp.get('q') || '').trim().toLowerCase()
  const tag = (sp.get('tag') || '').trim()
  const category = (sp.get('category') || '').trim()
  const system = (sp.get('system') || '').trim()
  const sort = (sp.get('sort') || 'default').trim()
  const onlineOnly = sp.get('online_only') === 'true'

  const matchCat = (r: (typeof DEMO_RELAYS)[number], cat: string) => {
    if (cat === 'reliable') return r.online === true && (r.uptime_30d_pct ?? 0) >= 99
    if (cat === 'open_reg') return r.register_enabled === true
    if (cat === 'fast') return r.online === true && r.latency_ms > 0 && r.latency_ms < 300
    if (cat === 'free') return r.tags.includes('free_trial')
    if (cat === 'tg_support') return r.tags.includes('telegram_support')
    if (cat === 'offline') return r.online === false
    return true
  }

  let list = DEMO_RELAYS.filter((r) => {
    if (onlineOnly && r.online !== true) return false
    if (category && !matchCat(r, category)) return false
    if (system && r.system !== system) return false
    if (tag && !r.tags.includes(tag)) return false
    if (q && !`${r.name} ${r.hostname} ${r.tags.join(' ')}`.toLowerCase().includes(q)) return false
    return true
  })

  list = [...list].sort((a, b) => {
    if (sort === 'latency_asc') return (a.latency_ms || 9999) - (b.latency_ms || 9999)
    if (sort === 'uptime_desc') return (b.uptime_30d_pct ?? 0) - (a.uptime_30d_pct ?? 0)
    if (sort === 'recent') return (b.last_checked_at ?? '').localeCompare(a.last_checked_at ?? '')
    return Number(b.online === true) - Number(a.online === true) || (b.uptime_30d_pct ?? 0) - (a.uptime_30d_pct ?? 0)
  })

  const categories: PublicRelayCategory[] = [
    { key: 'reliable', name: '高可用推荐', short_name: '高可用推荐', description: '当前在线且近 30 天探测可用率 ≥ 99%', count: DEMO_RELAYS.filter((r) => matchCat(r, 'reliable')).length },
    { key: 'open_reg', name: '开放注册', short_name: '开放注册', description: '支持自助开放注册', count: DEMO_RELAYS.filter((r) => matchCat(r, 'open_reg')).length },
    { key: 'fast', name: '极速低延迟', short_name: '极速低延迟', description: '实测延迟低于 300ms', count: DEMO_RELAYS.filter((r) => matchCat(r, 'fast')).length },
    { key: 'free', name: '免费 / 公益试用', short_name: '免费 / 公益', description: '支持免费试用或公益额度', count: DEMO_RELAYS.filter((r) => matchCat(r, 'free')).length },
    { key: 'tg_support', name: '有 TG 客服', short_name: '有 TG 客服', description: '附带 Telegram 支持渠道', count: DEMO_RELAYS.filter((r) => matchCat(r, 'tg_support')).length },
    { key: 'offline', name: '异常 / 离线', short_name: '异常 / 离线', description: '当前探测不可达', count: DEMO_RELAYS.filter((r) => matchCat(r, 'offline')).length },
  ]

  const systems: PublicRelaySystem[] = [
    { key: 'new_api', name: 'New API / One API', short_name: 'New API', description: 'New API / One API 面板', count: DEMO_RELAYS.filter((r) => r.system === 'new_api').length },
    { key: 'sub2api', name: 'Sub2API 网关', short_name: 'Sub2API', description: 'Sub2API 聚合网关', count: DEMO_RELAYS.filter((r) => r.system === 'sub2api').length },
    { key: 'other', name: '其他 / 自研系统', short_name: '其他系统', description: '自研面板或定制网关', count: DEMO_RELAYS.filter((r) => r.system === 'other').length },
  ]

  const paged = paginate(list, Number(sp.get('page') || 1), Number(sp.get('page_size') || 24))
  return {
    ...paged,
    total_all: DEMO_RELAYS.length,
    categories,
    systems,
  }
}

function handleDemoApi(url: URL, method: string): Response {
  const path = url.pathname.replace(/^\/api\/v1\/public/, '') || '/'
  const sp = url.searchParams

  // 静默消化本地访问埋点，避免控制台噪音
  if (method === 'POST' && (path === '/analytics/pageview' || /^\/products\/[^/]+\/events$/.test(path))) {
    return jsonResp({ ok: true, deduped: false })
  }

  // 写操作与认证接口在纯前端演示模式下返回友好引导
  if (path === '/auth/config') {
    const cfg: PublicAuthConfig = { register_enabled: false, require_email_verify: false, favorite_limit: 500 }
    return jsonResp(cfg)
  }
  if (method !== 'GET') {
    return jsonResp(
      { detail: '当前为本地演示模式（不含后端服务），登录、收藏、评价与提交收录请前往线上主站 https://lowb.cc 体验。' },
      403,
    )
  }

  if (path === '/overview') {
    const overview: PublicOverview = {
      product_count: DEMO_PRODUCTS.length,
      in_stock_count: DEMO_PRODUCTS.filter((p) => p.stock_status === 'available').length,
      shop_count: DEMO_SHOPS.length,
      relay_count: DEMO_RELAYS.length,
      relay_online_count: DEMO_RELAYS.filter((r) => r.online).length,
      supplier_count: DEMO_SUPPLIERS.length,
      category_count: DEMO_CATEGORY_DEFS.length,
      changes_24h: DEMO_CHANGES.length,
      price_drops_24h: DEMO_CHANGES.filter((c) => (c.price_delta_pct ?? 0) < 0).length,
      restocks_24h: DEMO_CHANGES.filter((c) => c.change_type === 'restock').length,
      sales_today: DEMO_SHOPS.reduce((acc, s) => acc + s.sales_today, 0),
      sales_7d: DEMO_SHOPS.reduce((acc, s) => acc + s.sales_7d, 0),
      last_synced_at: new Date().toISOString().slice(0, 19),
      modules: { products: true, shops: true, relays: true, suppliers: true, changes: true },
    }
    return jsonResp(overview)
  }

  if (path === '/catalog') {
    return jsonResp(buildCatalog(sp))
  }

  if (path === '/categories') {
    const cats: PublicCategory[] = DEMO_CATEGORY_DEFS.map((d) => {
      const prods = DEMO_PRODUCTS.filter((p) => p.category_code === d.code)
      return {
        code: d.code,
        group: d.group,
        name: d.name,
        count: prods.length,
        in_stock_count: prods.filter((p) => p.stock_status === 'available').length,
        min_price: d.base_min,
        median_price: d.base_median,
      }
    })
    return jsonResp(cats)
  }

  const trendMatch = path.match(/^\/categories\/([^/]+)\/trend$/)
  if (trendMatch) {
    const code = decodeURIComponent(trendMatch[1]!)
    const def = DEMO_CATEGORY_DEFS.find((d) => d.code === code) ?? DEMO_CATEGORY_DEFS[0]!
    return jsonResp(buildDemoCategoryTrend(def, Number(sp.get('days') || 30)))
  }

  if (path === '/facets') {
    return jsonResp(buildFacets(sp))
  }

  if (path === '/products') {
    const list = matchProducts(sp)
    return jsonResp(paginate(list, Number(sp.get('page') || 1), Number(sp.get('page_size') || 30)))
  }

  const commentsMatch = path.match(/^\/products\/([^/]+)\/comments$/)
  if (commentsMatch) {
    const pid = decodeURIComponent(commentsMatch[1]!)
    return jsonResp(paginate(buildDemoComments(pid), Number(sp.get('page') || 1), Number(sp.get('page_size') || 30)))
  }

  const prodMatch = path.match(/^\/products\/([^/]+)$/)
  if (prodMatch) {
    const pid = decodeURIComponent(prodMatch[1]!)
    const product = DEMO_PRODUCTS.find((p) => p.id === pid)
    if (!product) return jsonResp({ detail: '演示商品不存在，请返回目录或访问 lowb.cc 查看实时商品' }, 404)
    const shop = DEMO_SHOPS.find((s) => s.id === product.entity_id) ?? DEMO_SHOPS[0]!
    return jsonResp({
      product,
      user_vote: '',
      shop: {
        id: shop.id,
        name: shop.name,
        url: shop.url,
        hostname: shop.hostname,
        platform: shop.platform,
        tags: shop.tags,
      },
      history: buildDemoProductHistory(product),
      comments: buildDemoComments(product.id),
    })
  }

  if (path === '/changes') {
    const kind = (sp.get('kind') || 'all').trim()
    const category = (sp.get('category') || '').trim()
    const list = DEMO_CHANGES.filter((ev) => {
      if (category && ev.category_code !== category) return false
      if (kind === 'price_drop') return ev.change_type === 'price_change' && (ev.price_delta_pct ?? 0) < 0
      if (kind === 'price_up') return ev.change_type === 'price_change' && (ev.price_delta_pct ?? 0) > 0
      if (kind === 'restock') return ev.change_type === 'restock'
      if (kind === 'first_seen') return ev.change_type === 'first_seen'
      if (kind === 'out_of_stock') return ev.change_type === 'out_of_stock'
      return true
    })
    return jsonResp(list)
  }

  if (path === '/shops') {
    const q = (sp.get('q') || '').trim().toLowerCase()
    const category = (sp.get('category') || '').trim()
    const stock = (sp.get('stock') || '').trim()
    const sort = (sp.get('sort') || 'recent').trim()
    let list = DEMO_SHOPS.filter((s) => {
      if (q && !`${s.name} ${s.hostname}`.toLowerCase().includes(q)) return false
      if (category && !(s.matched_categories ?? []).includes(category)) return false
      if (stock === 'in_stock' && s.in_stock_count === 0) return false
      if (stock === 'out_of_stock' && s.in_stock_count > 0) return false
      return true
    })
    list = [...list].sort((a, b) => {
      if (sort === 'sales_7d') return b.sales_7d - a.sales_7d
      if (sort === 'sales_today') return b.sales_today - a.sales_today
      if (sort === 'total_sales') return (b.total_sales ?? 0) - (a.total_sales ?? 0)
      if (sort === 'products') return b.product_count - a.product_count
      if (sort === 'min_price') return (a.min_price ?? 9999) - (b.min_price ?? 9999)
      if (sort === 'in_stock') return b.in_stock_count - a.in_stock_count
      return (b.last_synced_at ?? '').localeCompare(a.last_synced_at ?? '')
    })
    return jsonResp(paginate(list, Number(sp.get('page') || 1), Number(sp.get('page_size') || 24)))
  }

  const shopMatch = path.match(/^\/shops\/([^/]+)$/)
  if (shopMatch) {
    const sid = decodeURIComponent(shopMatch[1]!)
    const shop = DEMO_SHOPS.find((s) => s.id === sid)
    if (!shop) return jsonResp({ detail: '演示小店不存在' }, 404)
    return jsonResp({
      shop,
      daily_stats: buildDemoEntityDailyStats(Number(sp.get('days') || 30), 'shop'),
      products: DEMO_PRODUCTS.filter((p) => p.entity_id === shop.id),
    })
  }

  if (path === '/relays') {
    return jsonResp(buildRelays(sp))
  }

  const relayMatch = path.match(/^\/relays\/([^/]+)$/)
  if (relayMatch) {
    const rid = decodeURIComponent(relayMatch[1]!)
    const relay = DEMO_RELAYS.find((r) => r.id === rid)
    if (!relay) return jsonResp({ detail: '演示中转站不存在' }, 404)
    return jsonResp(relay)
  }

  if (path === '/suppliers') {
    const q = (sp.get('q') || '').trim().toLowerCase()
    const platform = (sp.get('platform') || '').trim()
    const list = DEMO_SUPPLIERS.filter((s) => {
      if (platform && s.platform !== platform) return false
      if (q && !`${s.name} ${s.hostname} ${s.tags.join(' ')}`.toLowerCase().includes(q)) return false
      return true
    })
    return jsonResp(paginate(list, Number(sp.get('page') || 1), Number(sp.get('page_size') || 48)))
  }

  const supMatch = path.match(/^\/suppliers\/([^/]+)$/)
  if (supMatch) {
    const supId = decodeURIComponent(supMatch[1]!)
    const supplier = DEMO_SUPPLIERS.find((s) => s.id === supId)
    if (!supplier) return jsonResp({ detail: '演示供应商不存在' }, 404)
    return jsonResp({
      supplier,
      daily_stats: buildDemoEntityDailyStats(Number(sp.get('days') || 30), 'supplier'),
    })
  }

  return jsonResp({ detail: `演示模式未实现该接口：${path}` }, 404)
}

let installed = false

export function installDemoFetchInterceptor(): void {
  if (!IS_DEMO_MODE || installed || typeof window === 'undefined') return
  installed = true
  const nativeFetch = window.fetch.bind(window)

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url
    try {
      const parsed = new URL(rawUrl, window.location.origin)
      if (parsed.origin === window.location.origin && parsed.pathname.startsWith('/api/v1/public')) {
        const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase()
        return handleDemoApi(parsed, method)
      }
    } catch {
      // 非法 URL 交回原生 fetch 处理
    }
    return nativeFetch(input, init)
  }
}
