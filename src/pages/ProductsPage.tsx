import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { formatPrice, formatTime, publicApi } from '../api'
import type {
  CategoryTrendPoint,
  PublicCatalogCategory,
  PublicCatalogResp,
  PublicFacetsResp,
  PublicProduct,
  PublicShop,
} from '../api'
import { CategoryTrendChart } from '../components/Charts'
import { CatalogTable, StockRatio } from '../components/CatalogTable'
import { FavoriteButton } from '../components/FavoriteButton'
import { PlatformNav } from '../components/PlatformNav'
import { SelectMenu } from '../components/SelectMenu'
import type { SelectOption } from '../components/SelectMenu'
import {
  SITE_NAME,
  SITE_ORIGIN,
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildFaqJsonLd,
  usePageSeo,
} from '../lib/seo'
import './catalog.css'

const DELIVERY_LABELS: Record<string, string> = {
  finished_account: '成品号',
  recharge: '代充 / 直充',
  cdk: 'CDK / 卡密',
  shared: '拼车 / 车位',
  unspecified: '未标明',
}

// 已拆分套餐细类的旧粗分类路由 -> 自动平滑跳转至对应平台频道（保持旧站书签与外链不 404）
const LEGACY_CATEGORY_PLATFORM: Record<string, string> = {
  claude_account: 'claude',
  gemini_account: 'gemini',
  grok_account: 'grok',
  cursor_account: 'ai_tools',
}

type CatalogView = 'catalog' | 'offers' | 'merchants'

const views: { key: CatalogView; label: string }[] = [
  { key: 'catalog', label: '标准分类' },
  { key: 'offers', label: '全部报价' },
  { key: 'merchants', label: '相关商家' },
]

const CATALOG_DELIVERY_OPTIONS: readonly SelectOption[] = [
  { value: '', label: '全部交付形态' },
  { value: 'finished_account', label: '成品号' },
  { value: 'recharge', label: '代充 / 直充' },
  { value: 'cdk', label: 'CDK / 卡密' },
  { value: 'shared', label: '拼车 / 车位' },
]

const OFFER_DELIVERY_OPTIONS: readonly SelectOption[] = [
  { value: '', label: '全部交付方式' },
  { value: 'finished_account', label: '成品号' },
  { value: 'recharge', label: '代充 / 直充' },
  { value: 'cdk', label: 'CDK / 卡密' },
  { value: 'shared', label: '拼车 / 车位' },
]

const CATALOG_STOCK_OPTIONS: readonly SelectOption[] = [
  { value: '', label: '全部库存' },
  { value: 'in_stock', label: '仅有货分类' },
  { value: 'out_of_stock', label: '全部缺货' },
]

const OFFER_STOCK_OPTIONS: readonly SelectOption[] = [
  { value: '', label: '库存不限' },
  { value: 'in_stock', label: '仅有货' },
  { value: 'out_of_stock', label: '暂时缺货' },
  { value: 'unknown', label: '库存待确认' },
]

const MERCHANT_STOCK_OPTIONS: readonly SelectOption[] = [
  { value: '', label: '全部商家' },
  { value: 'in_stock', label: '仅当前有货商家' },
  { value: 'out_of_stock', label: '当前缺货商家' },
]

const OFFER_SORT_OPTIONS: readonly SelectOption[] = [
  { value: 'score_desc', label: '综合推荐' },
  { value: 'in_stock_price_asc', label: '有货优先 · 低价升序' },
  { value: 'price_asc', label: '价格从低到高' },
  { value: 'price_desc', label: '价格从高到低' },
  { value: 'synced_desc', label: '最近同步优先' },
  { value: 'name_asc', label: '名称 A-Z' },
]

const MERCHANT_SORT_OPTIONS: readonly SelectOption[] = [
  { value: 'in_stock', label: '有货商品最多' },
  { value: 'min_price', label: '最低报价优先' },
  { value: 'sales_7d', label: '近 7 日热销' },
  { value: 'total_sales', label: '官方累计销量' },
  { value: 'products', label: '覆盖 SKU 最多' },
  { value: 'recent', label: '最近同步' },
]

function formatRelativeSync(val: string | null | undefined): string {
  if (!val) return '—'
  const d = new Date(val.endsWith('Z') ? val : `${val}Z`)
  if (Number.isNaN(d.getTime())) return val
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000)
  if (diffMin < 1) return '刚刚'
  if (diffMin < 60) return `${diffMin}分钟前`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour}小时前`
  return formatTime(val)
}

export function ProductsPage() {
  const navigate = useNavigate()
  const layout = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLElement>(null)
  const { categoryCode, platformKey: routePlatformKey } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()

  const rawCat = categoryCode || searchParams.get('category') || ''
  const legacyRedirectPlatform = LEGACY_CATEGORY_PLATFORM[rawCat] || ''
  const activeCat = legacyRedirectPlatform ? '' : rawCat
  const isCategoryDetail = Boolean(activeCat)
  const rawView = (searchParams.get('view') || 'catalog').toLowerCase()
  const activeView: CatalogView = isCategoryDetail
    ? 'offers'
    : rawView === 'offers' || rawView === 'merchants'
      ? rawView
      : 'catalog'
  const queryPlatform = (searchParams.get('platform') || '').toLowerCase()
  const rawPlatform = (routePlatformKey || queryPlatform).toLowerCase()

  useEffect(() => {
    if (legacyRedirectPlatform) {
      const next = new URLSearchParams(searchParams)
      next.delete('category')
      next.delete('platform')
      const qs = next.toString()
      navigate(
        qs
          ? `/platforms/${encodeURIComponent(legacyRedirectPlatform)}?${qs}`
          : `/platforms/${encodeURIComponent(legacyRedirectPlatform)}`,
        { replace: true },
      )
      return
    }
    if (!isCategoryDetail && !routePlatformKey && queryPlatform) {
      const next = new URLSearchParams(searchParams)
      next.delete('platform')
      const qs = next.toString()
      navigate(
        qs
          ? `/platforms/${encodeURIComponent(queryPlatform)}?${qs}`
          : `/platforms/${encodeURIComponent(queryPlatform)}`,
        { replace: true },
      )
    }
  }, [legacyRedirectPlatform, isCategoryDetail, routePlatformKey, queryPlatform, navigate, searchParams])

  // 共享筛选参数
  const q = searchParams.get('q') || ''
  const excludeQ = searchParams.get('exclude_q') || ''
  const delivery = searchParams.get('delivery') || ''
  const stock = searchParams.get('stock') || ''
  const warranty = searchParams.get('warranty') === '1'
  const minPrice = searchParams.get('min_price') || ''
  const maxPrice = searchParams.get('max_price') || ''
  const selectedTags = useMemo(
    () =>
      (searchParams.get('tag') || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    [searchParams],
  )
  const tagKey = selectedTags.join(',')
  const defaultSort = activeView === 'merchants' ? 'in_stock' : 'score_desc'
  const sort = searchParams.get('sort') || defaultSort
  const page = Math.max(Number(searchParams.get('page') || '1') || 1, 1)

  // 本地受控输入态
  const [searchInput, setSearchInput] = useState(q)
  const [excludeInput, setExcludeInput] = useState(excludeQ)
  const [minPriceInput, setMinPriceInput] = useState(minPrice)
  const [maxPriceInput, setMaxPriceInput] = useState(maxPrice)
  const [showFilters, setShowFilters] = useState(
    Boolean(excludeQ || minPrice || maxPrice || (activeView === 'catalog' && (delivery || stock))),
  )
  const [showPricing, setShowPricing] = useState(false)
  const [showTrendChart, setShowTrendChart] = useState(false)

  useEffect(() => {
    setSearchInput(q)
  }, [q])
  useEffect(() => {
    setExcludeInput(excludeQ)
  }, [excludeQ])
  useEffect(() => {
    setMinPriceInput(minPrice)
  }, [minPrice])
  useEffect(() => {
    setMaxPriceInput(maxPrice)
  }, [maxPrice])

  // 数据状态（首屏同步读会话快照兜底，消除整页刷新时的加载闪烁）
  const [fullCatalog, setFullCatalog] = useState<PublicCatalogResp | null | undefined>(() =>
    publicApi.peekCatalog() ?? undefined,
  )
  const [viewCatalog, setViewCatalog] = useState<PublicCatalogResp | null>(null)
  const [filteredLoading, setFilteredLoading] = useState(false)
  const [retry, setRetry] = useState(0)
  const [requestFailed, setRequestFailed] = useState(false)

  const [facets, setFacets] = useState<PublicFacetsResp | null>(null)
  const [trend, setTrend] = useState<CategoryTrendPoint[]>([])

  const [items, setItems] = useState<PublicProduct[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [productsLoading, setProductsLoading] = useState(false)

  const [shops, setShops] = useState<PublicShop[]>([])
  const [shopsTotal, setShopsTotal] = useState(0)
  const [shopsTotalPages, setShopsTotalPages] = useState(1)
  const [shopsLoading, setShopsLoading] = useState(false)

  // 1. 拉取全站平台目录基线（供顶部平台栏、面包屑与单品类抬头汇总复用）
  useEffect(() => {
    let current = true
    publicApi.catalog()
      .then((data) => { if (current) setFullCatalog(data) })
      .catch(() => { if (current) setFullCatalog((prev) => (prev === undefined ? null : prev)) })
    return () => { current = false }
  }, [retry])

  const currentCatMeta: PublicCatalogCategory | undefined = useMemo(
    () => fullCatalog?.categories.find((c) => c.code === activeCat),
    [fullCatalog, activeCat],
  )
  const activePlatform = isCategoryDetail ? currentCatMeta?.platform_key || rawPlatform : rawPlatform
  const activePlatformMeta = useMemo(
    () => fullCatalog?.platforms.find((p) => p.key === activePlatform),
    [fullCatalog, activePlatform],
  )

  // 同平台下的兄弟子分类（单品类页快速横跳）
  const siblingCategories = useMemo(() => {
    if (!isCategoryDetail || !fullCatalog || !activePlatform) return []
    return fullCatalog.categories.filter((c) => c.platform_key === activePlatform)
  }, [isCategoryDetail, fullCatalog, activePlatform])

  // 无筛选时复用平台导航的完整目录。
  const filterCatalog = Boolean(rawPlatform || q || delivery || stock)
  useEffect(() => {
    if (legacyRedirectPlatform || activeView !== 'catalog' || !filterCatalog) return
    let current = true
    setRequestFailed(false)
    setFilteredLoading(true)
    publicApi.catalog({ platform: rawPlatform, q, delivery, stock })
      .then((data) => { if (current) setViewCatalog(data) })
      .catch(() => {
        if (!current) return
        setViewCatalog(null)
        setRequestFailed(true)
      })
      .finally(() => { if (current) setFilteredLoading(false) })
    return () => { current = false }
  }, [legacyRedirectPlatform, activeView, rawPlatform, q, delivery, stock, filterCatalog, retry])

  // 3. 单品类 30 天趋势图
  useEffect(() => {
    if (!activeCat) {
      setTrend([])
      setShowTrendChart(false)
      return
    }
    let current = true
    publicApi
      .categoryTrend(activeCat, 30)
      .then((pts) => {
        if (!current) return
        setTrend(pts)
        setShowTrendChart(pts.length >= 2)
      })
      .catch(() => { if (current) setTrend([]) })
    return () => { current = false }
  }, [activeCat])

  // 4. 高频精筛胶囊（仅在全部报价视图或单品类页加载）
  useEffect(() => {
    if (activeView !== 'offers') return
    let current = true
    publicApi
      .facets({
        platform: isCategoryDetail ? '' : rawPlatform,
        category: activeCat,
      })
      .then((data) => { if (current) setFacets(data) })
      .catch(() => { if (current) setFacets(null) })
    return () => { current = false }
  }, [activeView, isCategoryDetail, rawPlatform, activeCat])

  // 5. 报价列表加载（全部报价视图或单品类页）
  useEffect(() => {
    if (activeView !== 'offers') return
    let current = true
    setRequestFailed(false)
    setProductsLoading(true)
    publicApi
      .products({
        q,
        exclude_q: excludeQ,
        platform: isCategoryDetail ? '' : rawPlatform,
        category: activeCat,
        delivery,
        tag: tagKey,
        warranty,
        min_price: minPrice,
        max_price: maxPrice,
        stock,
        sort,
        page,
        page_size: 24,
      })
      .then((res) => {
        if (!current) return
        setItems(res.items)
        setTotal(res.total)
        setTotalPages(res.total_pages)
      })
      .catch(() => {
        if (!current) return
        setRequestFailed(true)
        setItems([])
        setTotal(0)
        setTotalPages(1)
      })
      .finally(() => { if (current) setProductsLoading(false) })
    return () => { current = false }
  }, [
    activeView,
    isCategoryDetail,
    rawPlatform,
    activeCat,
    q,
    excludeQ,
    delivery,
    tagKey,
    warranty,
    minPrice,
    maxPrice,
    stock,
    sort,
    page,
    retry,
  ])

  // 6. 相关商家视图加载
  useEffect(() => {
    if (isCategoryDetail || activeView !== 'merchants') return
    let current = true
    setRequestFailed(false)
    setShopsLoading(true)
    publicApi
      .shops({
        q,
        platform: rawPlatform,
        stock,
        sort,
        page,
        page_size: 24,
      })
      .then((res) => {
        if (!current) return
        setShops(res.items)
        setShopsTotal(res.total)
        setShopsTotalPages(res.total_pages)
      })
      .catch(() => {
        if (!current) return
        setRequestFailed(true)
        setShops([])
        setShopsTotal(0)
        setShopsTotalPages(1)
      })
      .finally(() => { if (current) setShopsLoading(false) })
    return () => { current = false }
  }, [isCategoryDetail, activeView, rawPlatform, q, stock, sort, page, retry])

  function updateParams(patch: Record<string, string>) {
    const next = new URLSearchParams(searchParams)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if (!('page' in patch)) next.delete('page')
    setSearchParams(next)
    if ('page' in patch) panel.current?.scrollIntoView()
  }

  function switchPlatform(_platformKey: string) {
    if (layout.current && layout.current.getBoundingClientRect().top < 0) layout.current.scrollIntoView()
  }

  function switchView(nextView: CatalogView) {
    const next = new URLSearchParams()
    if (!routePlatformKey && rawPlatform) next.set('platform', rawPlatform)
    if (nextView !== 'catalog') next.set('view', nextView)
    if (q) next.set('q', q)
    setSearchParams(next)
  }

  function toggleTag(t: string) {
    const set = new Set(selectedTags)
    if (set.has(t)) set.delete(t)
    else set.add(t)
    updateParams({ tag: Array.from(set).join(',') })
  }

  function resetAllFilters() {
    setSearchInput('')
    setExcludeInput('')
    setMinPriceInput('')
    setMaxPriceInput('')
    const next = new URLSearchParams()
    if (!isCategoryDetail && !routePlatformKey && rawPlatform) next.set('platform', rawPlatform)
    if (!isCategoryDetail && activeView !== 'catalog') next.set('view', activeView)
    setSearchParams(next)
  }

  const activeFilterCount =
    (activeView === 'catalog'
      ? Number(Boolean(delivery)) + Number(Boolean(stock))
      : activeView === 'merchants'
        ? Number(Boolean(stock)) + Number(sort !== 'in_stock')
        : Number(Boolean(delivery)) +
          Number(Boolean(stock)) +
          Number(warranty) +
          Number(Boolean(excludeQ)) +
          Number(Boolean(minPrice || maxPrice)) +
          selectedTags.length) + Number(Boolean(q))

  const categoryCount = activePlatformMeta?.category_count ?? fullCatalog?.total_categories
  const productCount = activePlatformMeta?.product_count ?? fullCatalog?.total_products
  const stockCount = activePlatformMeta?.in_stock_count ?? fullCatalog?.total_in_stock
  const catalogLoading = filterCatalog ? filteredLoading : fullCatalog === undefined
  const loadFailed = activeView === 'catalog' && !filterCatalog ? fullCatalog === null : requestFailed
  const loading = activeView === 'catalog' ? catalogLoading : activeView === 'offers' ? productsLoading : shopsLoading
  const catalogRows = (filterCatalog ? viewCatalog : fullCatalog)?.categories ?? []
  const resultTotal = activeView === 'merchants' ? shopsTotal : total
  const pageCount = activeView === 'merchants' ? shopsTotalPages : totalPages

  // 页头标题、GEO 实时摘要与动态 SEO 元数据
  const pageTitle = isCategoryDetail
    ? `${currentCatMeta?.name ?? activeCat} 价格对比`
    : activeView === 'offers'
      ? `${activePlatformMeta ? activePlatformMeta.name : '全站'} 全部报价`
      : activeView === 'merchants'
        ? `${activePlatformMeta ? activePlatformMeta.name : '全站'} 相关商家`
        : `${activePlatformMeta ? activePlatformMeta.name : '全站'} 标准分类报价`

  const categorySummaryText = useMemo(() => {
    if (!isCategoryDetail || !currentCatMeta) return ''
    const delta = currentCatMeta.trend_delta_pct
    const deltaText =
      delta === null
        ? ''
        : delta < 0
          ? `，近 7 天中位价回落 ${Math.abs(delta)}%`
          : delta > 0
            ? `，近 7 天中位价上涨 ${delta}%`
            : '，近 7 天行情持平'
    return (
      `Lowb.cc 当前共追踪 ${currentCatMeta.name} 在售报价 ${currentCatMeta.count.toLocaleString('zh-CN')} 条` +
      `（有货 ${currentCatMeta.in_stock_count.toLocaleString('zh-CN')} 条），覆盖 ${currentCatMeta.shop_count} 家活跃自助小店。` +
      `常规有货最低价 ${formatPrice(currentCatMeta.min_price)}，带质保最低价 ${formatPrice(currentCatMeta.warranty_min_price)}，` +
      `市场中位价 ${formatPrice(currentCatMeta.median_price)}${deltaText}。`
    )
  }, [isCategoryDetail, currentCatMeta])

  const geoFaqs = useMemo(() => {
    if (isCategoryDetail && currentCatMeta) {
      return [
        {
          q: `${currentCatMeta.name} 目前市场行情是多少？`,
          a: categorySummaryText,
        },
        {
          q: `选购 ${currentCatMeta.name} 时「有货最低价」和「质保最低价」有什么区别？`,
          a: '有货最低价已自动过滤拼车/车位、日抛/速刷、临期尾号与测试占位；质保最低价进一步限定为标明订阅或长期质保的常规有货商品，更适合作为长期稳定使用的预算基准。',
        },
        {
          q: `购买 ${currentCatMeta.name} 如何核实商家与避免先涨后降？`,
          a: '点击任意商品可查看近 90 天价格与库存变动历史、真实买家推荐率与避坑评价，并可进入供应小店档案核查累计成交与平台保证金。',
        },
      ]
    }
    if (!isCategoryDetail && activePlatformMeta) {
      const catNames = catalogRows.slice(0, 8).map((c) => c.name).join('、')
      return [
        {
          q: `${activePlatformMeta.name} 频道包含哪些细分品类？`,
          a:
            `当前共覆盖 ${activePlatformMeta.category_count} 个标准分类、${activePlatformMeta.product_count.toLocaleString('zh-CN')} 条在售报价` +
            `（有货 ${activePlatformMeta.in_stock_count.toLocaleString('zh-CN')} 条）` +
            (catNames ? `，涵盖 ${catNames}${catalogRows.length > 8 ? ' 等' : ''}。` : '。'),
        },
        {
          q: `如何快速比价并筛选靠谱的 ${activePlatformMeta.name} 商家？`,
          a: '点进具体细分分类可同时对比有货最低价、质保最低价、市场中位价及 7 日价格趋势，也可切换「相关商家」视图按近 7 日热销与在库率排序筛选小店。',
        },
      ]
    }
    return []
  }, [isCategoryDetail, currentCatMeta, categorySummaryText, activePlatformMeta, catalogRows])

  const hasFilterQuery = Boolean(
    activeFilterCount > 0 || activeView !== 'catalog' || page > 1,
  )
  const invalidPlatformRoute = Boolean(
    !isCategoryDetail && routePlatformKey && fullCatalog && !activePlatformMeta,
  )

  const seoConfig = useMemo(() => {
    if (invalidPlatformRoute) {
      return {
        title: `频道未找到 (404) · ${SITE_NAME}`,
        description: '未找到对应的平台频道，请返回 Lowb.cc 行情查看全部标准分类行情。',
        canonicalPath: `/platforms/${encodeURIComponent(routePlatformKey || '')}`,
        robots: 'noindex, nofollow',
      }
    }
    if (isCategoryDetail) {
      const name = currentCatMeta?.name ?? activeCat
      const canonicalPath = `/categories/${encodeURIComponent(activeCat)}`
      const crumbs = [
        { name: '首页', path: '/' },
        ...(activePlatformMeta
          ? [{ name: activePlatformMeta.name, path: `/platforms/${encodeURIComponent(activePlatformMeta.key)}` }]
          : []),
        { name, path: canonicalPath },
      ]
      const jsonLd: Record<string, unknown>[] = [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: `${name} 价格对比与实时行情`,
          description: categorySummaryText || `${name} 实时小店报价对比与 30 天价格趋势追踪。`,
          url: buildCanonicalUrl(canonicalPath),
          inLanguage: 'zh-CN',
          ...(currentCatMeta
            ? {
                mainEntity: {
                  '@type': 'Product',
                  name,
                  category: currentCatMeta.group,
                  offers: {
                    '@type': 'AggregateOffer',
                    priceCurrency: 'CNY',
                    offerCount: currentCatMeta.in_stock_count || currentCatMeta.count,
                    ...(currentCatMeta.min_price !== null ? { lowPrice: Number(currentCatMeta.min_price.toFixed(2)) } : {}),
                    ...(currentCatMeta.median_price !== null ? { highPrice: Number(currentCatMeta.median_price.toFixed(2)) } : {}),
                  },
                },
              }
            : {}),
        },
        buildBreadcrumbJsonLd(crumbs),
        ...(geoFaqs.length ? [buildFaqJsonLd(geoFaqs)] : []),
      ]
      return {
        title: `${name} 价格对比与实时行情 · ${SITE_NAME}`,
        description: categorySummaryText || `${name} 实时小店报价对比、质保底价与 30 天价格趋势追踪。`,
        canonicalPath,
        robots: activeFilterCount > 0 || page > 1 ? 'noindex, follow' : 'index, follow',
        jsonLd,
      }
    }
    if (activePlatformMeta) {
      const canonicalPath = `/platforms/${encodeURIComponent(activePlatformMeta.key)}`
      const desc = `${activePlatformMeta.name} 频道实时聚合 ${activePlatformMeta.category_count} 个标准分类、${activePlatformMeta.product_count.toLocaleString('zh-CN')} 条公开小店报价（${activePlatformMeta.in_stock_count.toLocaleString('zh-CN')} 条有货）。${activePlatformMeta.description}。`
      const jsonLd: Record<string, unknown>[] = [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: `${activePlatformMeta.name} 实时行情报价`,
          description: desc,
          url: buildCanonicalUrl(canonicalPath),
          inLanguage: 'zh-CN',
        },
        buildBreadcrumbJsonLd([
          { name: '首页', path: '/' },
          { name: activePlatformMeta.name, path: canonicalPath },
        ]),
        ...(geoFaqs.length ? [buildFaqJsonLd(geoFaqs)] : []),
      ]
      return {
        title: `${activePlatformMeta.name} 行情报价与小店比价 · ${SITE_NAME}`,
        description: desc,
        canonicalPath,
        robots: hasFilterQuery ? 'noindex, follow' : 'index, follow',
        jsonLd,
      }
    }
    const homeDesc = fullCatalog
      ? `Lowb.cc 实时追踪 ${fullCatalog.total_products.toLocaleString('zh-CN')} 条公开小店数字商品报价（${fullCatalog.total_in_stock.toLocaleString('zh-CN')} 条有货）与 ${fullCatalog.total_categories} 个标准分类行情，覆盖 ChatGPT/Claude/Gemini 账号比价、API 中转站可用率监控与 90 天调价追踪。`
      : '聚合公开渠道的自助小店商品实时报价、ChatGPT/Claude/Gemini 账号行情比价、API 中转站可用率监控与 90 天价格库存历史追踪。'
    return {
      title: `${SITE_NAME} · AI 账号比价、自助小店榜、API 中转站与货源历史追踪`,
      description: homeDesc,
      canonicalPath: '/',
      robots: hasFilterQuery ? 'noindex, follow' : 'index, follow',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: SITE_NAME,
          url: `${SITE_ORIGIN}/`,
          inLanguage: 'zh-CN',
          potentialAction: {
            '@type': 'SearchAction',
            target: `${SITE_ORIGIN}/?view=offers&q={search_term_string}`,
            'query-input': 'required name=search_term_string',
          },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name: SITE_NAME,
          url: `${SITE_ORIGIN}/`,
          logo: `${SITE_ORIGIN}/lowb.svg`,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'Dataset',
          name: 'Lowb.cc 公开数字商品与 API 中转站实时行情数据集',
          description: homeDesc,
          url: `${SITE_ORIGIN}/`,
          isAccessibleForFree: true,
          inLanguage: 'zh-CN',
        },
      ],
    }
  }, [
    invalidPlatformRoute,
    routePlatformKey,
    isCategoryDetail,
    currentCatMeta,
    activeCat,
    activePlatformMeta,
    categorySummaryText,
    geoFaqs,
    activeFilterCount,
    page,
    hasFilterQuery,
    fullCatalog,
  ])

  usePageSeo(seoConfig)

  const searchPlaceholder = activeView === 'catalog'
    ? '搜索分类或商品'
    : activeView === 'merchants' ? '搜索店铺或域名' : '搜索商品或店铺'

  const sortOptions = activeView === 'merchants' ? MERCHANT_SORT_OPTIONS : OFFER_SORT_OPTIONS

  return (
    <div className="catalog-layout" ref={layout}>
      <PlatformNav
        catalog={fullCatalog ?? null}
        active={activePlatform}
        viewParam={!isCategoryDetail && activeView !== 'catalog' ? activeView : ''}
        onSelect={switchPlatform}
      />
      <div className="catalog-content">
        {isCategoryDetail && (
          <section className="hero-card category-hero">
            <div className="breadcrumb" style={{ marginBottom: 8 }}>
              <Link to="/">全部分类</Link>
              {activePlatformMeta && (
                <>
                  <span>/</span>
                  <Link to={`/platforms/${encodeURIComponent(activePlatformMeta.key)}`}>
                    {activePlatformMeta.name}
                  </Link>
                </>
              )}
              <span>/</span>
              <b>{currentCatMeta?.name ?? activeCat}</b>
            </div>

            <div className="hero-row">
              <div>
                {currentCatMeta && (
                  <div className="category-tags">
                    {activePlatformMeta && <span className="pill sky">{activePlatformMeta.name}</span>}
                    <span className="pill muted">{currentCatMeta.group}</span>
                    {currentCatMeta.top_deliveries.map((d) => (
                      <span key={d} className="pill muted">
                        {d}
                      </span>
                    ))}
                  </div>
                )}
                <h1>{pageTitle}</h1>
                {categorySummaryText && <p className="geo-summary">{categorySummaryText}</p>}
              </div>

              <div className="category-actions">
                <button
                  type="button"
                  className="btn"
                  aria-expanded={showTrendChart}
                  onClick={() => setShowTrendChart((v) => !v)}
                >
                  {showTrendChart ? '收起 30 天走势' : '30 天行情走势'}
                </button>
                <Link to="/changes" className="btn primary">实时降价与补货 →</Link>
              </div>
            </div>

            {/* 单品类核心行情 KPI + 同平台兄弟分类横跳 */}
            {currentCatMeta && (
              <>
                <div className="kpi-strip" style={{ marginTop: 14 }}>
                  <div className="kpi-box" title="仅统计常规有货报价，已自动排除拼车、速刷/日抛与临期尾号">
                    <span>有货最低价</span>
                    <strong className="mono" style={{ color: 'var(--green)' }}>
                      {formatPrice(currentCatMeta.min_price)}
                    </strong>
                  </div>
                  <div className="kpi-box" title="优先统计带订阅/长期质保的常规有货报价">
                    <span>质保最低价</span>
                    <strong className="mono" style={{ color: 'var(--brand)' }}>
                      {formatPrice(currentCatMeta.warranty_min_price)}
                    </strong>
                  </div>
                  <div className="kpi-box">
                    <span>市场中位价</span>
                    <strong className="mono">{formatPrice(currentCatMeta.median_price)}</strong>
                  </div>
                  <div className="kpi-box">
                    <span>有货 / 总报价</span>
                    <strong className="mono">
                      {currentCatMeta.in_stock_count.toLocaleString('zh-CN')} /{' '}
                      {currentCatMeta.count.toLocaleString('zh-CN')}
                    </strong>
                  </div>
                  <div className="kpi-box">
                    <span>覆盖活跃小店</span>
                    <strong className="mono">{currentCatMeta.shop_count} 家</strong>
                  </div>
                </div>

                {siblingCategories.length > 1 && (
                  <div className="subcat-strip" aria-label="同平台其他分类">
                    <span className="muted" style={{ fontSize: 12 }}>
                      同频道分类：
                    </span>
                    {siblingCategories.map((sc) => (
                      <Link
                        key={sc.code}
                        to={`/categories/${encodeURIComponent(sc.code)}`}
                        className={`chip${sc.code === activeCat ? ' active' : ''}`}
                      >
                        <span>{sc.name}</span>
                        <small className="mono">{sc.count}</small>
                      </Link>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {isCategoryDetail && showTrendChart && <CategoryTrendChart points={trend} />}

        <section className="market-panel" ref={panel} aria-label={pageTitle}>
          <div className="market-controls">
            {!isCategoryDetail && (
              <div className="market-heading">
                <h1 className="visually-hidden">{pageTitle}</h1>
                <div className="view-switch" role="group" aria-label="视图切换">
                  {views.map(({ key, label }) => (
                    <button
                      key={key}
                      type="button"
                      className="view-tab"
                      aria-pressed={activeView === key}
                      onClick={() => switchView(key)}
                    >
                      {label}
                      {key === 'catalog' && categoryCount != null && <span className="mono">{categoryCount}</span>}
                    </button>
                  ))}
                </div>
                <Link className="changes-link" to="/changes">
                  <svg className="line-icon" width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M2 12h5l3-9 4 18 3-9h5" />
                  </svg>
                  实时降价与补货
                  <svg className="line-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                </Link>
              </div>
            )}

            <div className="catalog-toolbar">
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
                  aria-label={searchPlaceholder}
                  placeholder={searchPlaceholder}
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
                <button type="submit" className="btn primary">搜索</button>
              </form>
              <button
                type="button"
                className={`btn filter-toggle${activeFilterCount > 0 ? ' has-active' : ''}`}
                aria-expanded={showFilters}
                onClick={() => setShowFilters((v) => !v)}
              >
                <svg className="line-icon" width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 7h3m5 0h10M3 17h10m5 0h3" />
                  <circle cx="8.5" cy="7" r="2.5" />
                  <circle cx="15.5" cy="17" r="2.5" />
                </svg>
                筛选{activeFilterCount > 0 && <span>{activeFilterCount}</span>}
              </button>
              {activeFilterCount > 0 && (
                <button type="button" className="reset-button" onClick={resetAllFilters}>重置</button>
              )}
              {activeView === 'catalog' && (
                <div className="catalog-summary mono">
                  {activeFilterCount ? (
                    <span>匹配 <b>{loading || loadFailed ? '—' : catalogRows.length}</b> 个分类</span>
                  ) : productCount != null && stockCount != null && (
                    <span><b>{productCount.toLocaleString('zh-CN')}</b> 条报价 · <b>{stockCount.toLocaleString('zh-CN')}</b> 条有货</span>
                  )}
                  <button className="pricing-info" type="button" aria-expanded={showPricing} onClick={() => setShowPricing(!showPricing)}>
                    <svg className="line-icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 11v5M12 8h.01" />
                    </svg>
                    报价说明
                  </button>
                </div>
              )}
            </div>
            {showPricing && activeView === 'catalog' && (
              <div className="pricing-note">
                报价来自公开渠道，交易前请核实价格与售后。最低价优先采用常规有货报价，排除拼车、速刷、日抛和临期号。
                缺少常规报价时显示其他有货报价，全部缺货时显示参考价。质保价优先采用长期质保报价。
              </div>
            )}

            {/* 可折叠高级筛选面板 */}
            {showFilters && activeView === 'catalog' && (
              <div className="adv-filter-box">
                <div className="adv-field">
                  <label htmlFor="delivery">交付形态</label>
                  <SelectMenu
                    id="delivery"
                    ariaLabel="交付形态"
                    value={delivery}
                    options={CATALOG_DELIVERY_OPTIONS}
                    onChange={(next) => updateParams({ delivery: next })}
                    fullWidth
                  />
                </div>
                <div className="adv-field">
                  <label htmlFor="stock">库存状态</label>
                  <SelectMenu
                    id="stock"
                    ariaLabel="库存状态"
                    value={stock}
                    options={CATALOG_STOCK_OPTIONS}
                    onChange={(next) => updateParams({ stock: next })}
                    fullWidth
                  />
                </div>
                <div className="adv-field">
                  <button type="button" className="btn" onClick={resetAllFilters}>
                    重置筛选
                  </button>
                </div>
              </div>
            )}

            {showFilters && activeView === 'offers' && (
              <form
                className="adv-filter-box"
                onSubmit={(e) => {
                  e.preventDefault()
                  updateParams({
                    exclude_q: excludeInput.trim(),
                    min_price: minPriceInput.trim(),
                    max_price: maxPriceInput.trim(),
                  })
                }}
              >
                <div className="adv-field">
                  <label htmlFor="delivery">交付方式</label>
                  <SelectMenu
                    id="delivery"
                    ariaLabel="交付方式"
                    value={delivery}
                    options={OFFER_DELIVERY_OPTIONS}
                    onChange={(next) => updateParams({ delivery: next })}
                    fullWidth
                  />
                </div>
                <div className="adv-field">
                  <label htmlFor="stock">库存状态</label>
                  <SelectMenu
                    id="stock"
                    ariaLabel="库存状态"
                    value={stock}
                    options={OFFER_STOCK_OPTIONS}
                    onChange={(next) => updateParams({ stock: next })}
                    fullWidth
                  />
                </div>
                <div className="adv-field">
                  <label htmlFor="min-price">价格区间 (¥)</label>
                  <div className="adv-price-row">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      id="min-price" aria-label="最低价" placeholder="最低价"
                      value={minPriceInput}
                      onChange={(e) => setMinPriceInput(e.target.value)}
                    />
                    <span className="muted">-</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      aria-label="最高价" placeholder="最高价"
                      value={maxPriceInput}
                      onChange={(e) => setMaxPriceInput(e.target.value)}
                    />
                  </div>
                </div>
                <div className="adv-field">
                  <label htmlFor="exclude">排除关键词（空格分隔）</label>
                  <input id="exclude"
                    type="text"
                    placeholder="例如：日抛 共享 无质保"
                    value={excludeInput}
                    onChange={(e) => setExcludeInput(e.target.value)}
                  />
                </div>
                <div className="adv-field">
                  <label htmlFor="sort">排序方式</label>
                  <SelectMenu
                    id="sort"
                    ariaLabel="排序方式"
                    value={sort}
                    options={sortOptions}
                    onChange={(next) => updateParams({ sort: next })}
                    fullWidth
                  />
                </div>
                <div className="adv-field" style={{ flexDirection: 'row', gap: 6 }}>
                  <button type="submit" className="btn primary" style={{ flex: 1 }}>
                    应用
                  </button>
                  <button type="button" className="btn" onClick={resetAllFilters}>
                    重置
                  </button>
                </div>
              </form>
            )}

            {showFilters && activeView === 'merchants' && (
              <div className="adv-filter-box">
                <div className="adv-field">
                  <label htmlFor="stock">库存状态</label>
                  <SelectMenu
                    id="stock"
                    ariaLabel="库存状态"
                    value={stock}
                    options={MERCHANT_STOCK_OPTIONS}
                    onChange={(next) => updateParams({ stock: next })}
                    fullWidth
                  />
                </div>
                <div className="adv-field">
                  <label htmlFor="sort">排序维度</label>
                  <SelectMenu
                    id="sort"
                    ariaLabel="排序维度"
                    value={sort}
                    options={sortOptions}
                    onChange={(next) => updateParams({ sort: next })}
                    fullWidth
                  />
                </div>
                <div className="adv-field">
                  <button type="button" className="btn" onClick={resetAllFilters}>
                    重置筛选
                  </button>
                </div>
              </div>
            )}

            {/* 全部报价与单品类共用的快捷筛选 */}
            {activeView === 'offers' && (
              <div className="facet-strip" aria-label="快捷特征筛选">
                <button
                  type="button"
                  className={`facet-chip${stock === 'in_stock' ? ' active-green' : ''}`}
                  aria-pressed={stock === 'in_stock'}
                  onClick={() => updateParams({ stock: stock === 'in_stock' ? '' : 'in_stock' })}
                >
                  <span>仅有货</span>
                  {facets && <small className="mono">{facets.in_stock_count.toLocaleString('zh-CN')}</small>}
                </button>
                {(!facets || facets.warranty_count > 0) && (
                  <button
                    type="button"
                    className={`facet-chip${warranty ? ' active' : ''}`}
                    aria-pressed={warranty}
                    onClick={() => updateParams({ warranty: warranty ? '' : '1' })}
                  >
                    <span>带质保</span>
                    {facets && <small className="mono">{facets.warranty_count.toLocaleString('zh-CN')}</small>}
                  </button>
                )}
                {(facets?.deliveries ?? []).map((d) => (
                  <button
                    key={`d-${d.value}`}
                    type="button"
                    className={`facet-chip${delivery === d.value ? ' active' : ''}`}
                    aria-pressed={delivery === d.value}
                    onClick={() => updateParams({ delivery: delivery === d.value ? '' : d.value })}
                  >
                    <span>{d.label}</span>
                    <small className="mono">{d.count.toLocaleString('zh-CN')}</small>
                  </button>
                ))}
                {(facets?.tags ?? [])
                  .filter((t) => t.value !== '带质保' && t.value !== '首登质保')
                  .slice(0, 10)
                  .map((t) => {
                    const on = selectedTags.includes(t.value)
                    return (
                      <button
                        key={`t-${t.value}`}
                        type="button"
                        className={`facet-chip${on ? ' active' : ''}`}
                        aria-pressed={on}
                        onClick={() => toggleTag(t.value)}
                      >
                        <span>{t.label}</span>
                        <small className="mono">{t.count.toLocaleString('zh-CN')}</small>
                      </button>
                    )
                  })}
              </div>
            )}

            {activeView !== 'catalog' && (
              <div className="results-heading muted">
                <span>
                  共 <b className="mono">{loading || loadFailed ? '—' : resultTotal.toLocaleString('zh-CN')}</b>
                  {activeView === 'merchants' ? ' 家活跃商家' : ' 条报价'}
                </span>
                {!showFilters && (
                  <SelectMenu
                    ariaLabel="排序方式"
                    value={sort}
                    options={sortOptions}
                    onChange={(next) => updateParams({ sort: next })}
                    icon="sort"
                    align="right"
                    size="sm"
                    minMenuWidth={188}
                  />
                )}
              </div>
            )}
          </div>

          {loading ? (
            <div role="status" className="list-state">正在加载…</div>
          ) : loadFailed ? (
            <div role="alert" className="list-state">
              暂时无法加载数据
              <button type="button" className="btn" onClick={() => {
                if (!fullCatalog) setFullCatalog(undefined)
                setRetry((v) => v + 1)
              }}>重新加载</button>
            </div>
          ) : activeView === 'catalog' && (
            catalogRows.length ? <CatalogTable rows={catalogRows} /> : (
              <div role="status" className="list-state">
                暂无匹配分类，请尝试重置筛选或切换至全部报价
              </div>
            )
          )}

          {/* ================= 视图 2：全部报价 / 单品类比价表 ================= */}
          {!loading && !loadFailed && activeView === 'offers' && (
            <div className="market-results">
              <table className="data-table market-table offers-table">
                <thead>
                  <tr>
                    <th className="col-stock">库存状态</th>
                    <th className="col-product">商品名称 / 特征</th>
                    {!isCategoryDetail && <th className="col-category">分类 / 交付</th>}
                    <th className="col-price">价格</th>
                    <th className="col-shop">来源小店</th>
                    <th className="col-synced">最近确认</th>
                    <th className="col-actions">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((p) => (
                    <tr className="offer-row" key={p.id}>
                      <td className="mono">
                        {p.stock_status === 'available' ? (
                          <span className="pill green">有货{p.stock_count !== null && ` (${p.stock_count})`}</span>
                        ) : p.stock_status === 'out_of_stock' ? (
                          <span className="pill amber">缺货</span>
                        ) : (
                          <span className="pill muted">待确认</span>
                        )}
                      </td>
                      <td className="offer-product">
                        <Link
                          to={`/products/${encodeURIComponent(p.id)}`}
                          style={{ fontWeight: 600, color: 'var(--text)' }}
                          onClick={() => {
                            if (q.trim()) {
                              void publicApi.recordProductEvent(p.id, 'search_click', q.trim()).catch(() => undefined)
                            }
                          }}
                        >
                          {p.name}
                        </Link>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                          {isCategoryDetail && p.delivery_type !== 'unspecified' && (
                            <span className="pill sky">
                              {DELIVERY_LABELS[p.delivery_type] ?? p.delivery_type}
                            </span>
                          )}
                          {p.attr_tags.slice(0, 5).map((t) => (
                            <span
                              key={t}
                              className={`pill ${t.includes('质保') ? 'green' : 'muted'}`}
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </td>
                      {!isCategoryDetail && (
                        <td className="offer-category">
                          <Link
                            to={`/categories/${encodeURIComponent(p.category_code)}`}
                            style={{ fontSize: 12, fontWeight: 500 }}
                          >
                            {p.category_name}
                          </Link>
                          <div className="muted" style={{ fontSize: 11 }}>
                            {DELIVERY_LABELS[p.delivery_type] ?? p.delivery_type}
                          </div>
                        </td>
                      )}
                      <td className="offer-price price-main mono">
                        {formatPrice(p.price, p.currency)}
                      </td>
                      <td className="offer-shop">
                        <Link to={`/shops/${encodeURIComponent(p.entity_id)}`} style={{ fontWeight: 500 }}>
                          {p.shop_name}
                        </Link>
                      </td>
                      <td className="sync-time mono muted" title={formatTime(p.last_synced_at)}>
                        {formatRelativeSync(p.last_synced_at)}
                      </td>
                      <td className="row-actions">
                        <div>
                          {p.product_url && (
                            <a
                              href={p.product_url}
                              target="_blank"
                              rel="noopener noreferrer nofollow ugc"
                              className="btn primary"
                              onClick={() => {
                                void publicApi
                                  .recordProductEvent(p.id, 'outbound_click', q.trim())
                                  .catch(() => undefined)
                                if (q.trim()) {
                                  void publicApi
                                    .recordProductEvent(p.id, 'search_click', q.trim())
                                    .catch(() => undefined)
                                }
                              }}
                            >
                              直达 ↗
                            </a>
                          )}
                          <Link
                            to={`/products/${encodeURIComponent(p.id)}`}
                            className="btn"
                          >
                            走势
                          </Link>
                          <FavoriteButton
                            targetType="product"
                            targetId={p.id}
                            size="sm"
                            showLabel={false}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={isCategoryDetail ? 6 : 7} style={{ textAlign: 'center', padding: 32 }} className="muted">
                        未找到匹配报价，请放宽筛选条件或清空排除关键词
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ================= 视图 3：相关商家（按当前平台过滤小店） ================= */}
          {!loading && !loadFailed && activeView === 'merchants' && (
            <div className="market-results">
              <table className="data-table market-table shops-table">
                <thead>
                  <tr>
                    <th>商家 / 店铺</th>
                    <th>主营覆盖</th>
                    <th>有货 / SKU</th>
                    <th>最低报价</th>
                    <th>销量热度</th>
                    <th>最近同步</th>
                    <th className="col-actions">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {shops.map((s) => {
                    return (
                      <tr className="shop-row" key={s.id}>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                            <Link to={`/shops/${encodeURIComponent(s.id)}`} style={{ fontWeight: 600 }}>
                              {s.name}
                            </Link>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                              <span className="muted mono" style={{ fontSize: 11 }}>
                                {s.hostname}
                              </span>
                              {s.deposit_money !== null && s.deposit_money > 0 && (
                                <span className="pill green">保证金 ¥{s.deposit_money}</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="shop-categories">
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            {(s.matched_categories ?? []).length > 0 ? (
                              (s.matched_categories ?? []).map((mc) => (
                                <span key={mc} className="pill muted">
                                  {mc}
                                </span>
                              ))
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </div>
                        </td>
                        <td className="shop-stock">
                          <span className="card-label">有货 / SKU</span>
                          <StockRatio available={s.in_stock_count} total={s.product_count} />
                        </td>
                        <td className="shop-price price-main mono">
                          <span className="card-label">最低报价</span>
                          {formatPrice(s.min_price)}
                        </td>
                        <td className="shop-sales mono">
                          {s.total_sales !== null ? (
                            <div>累计 {s.total_sales.toLocaleString('zh-CN')} 单</div>
                          ) : (
                            <div className="muted">—</div>
                          )}
                          {(s.sales_7d > 0 || s.est_stock_sold_7d > 0) && (
                            <div className="muted" style={{ fontSize: 11 }}>
                              近7天 {s.sales_7d > 0 ? `${s.sales_7d} 单` : `估售 ${s.est_stock_sold_7d} 件`}
                            </div>
                          )}
                        </td>
                        <td className="sync-time mono muted" title={formatTime(s.last_synced_at)}>
                          {formatRelativeSync(s.last_synced_at)}
                        </td>
                        <td className="row-actions">
                          <div>
                            <Link
                              to={`/shops/${encodeURIComponent(s.id)}`}
                              className="btn primary"
                            >
                              看商品
                            </Link>
                            {s.url && (
                              <a
                                href={s.url}
                                target="_blank"
                                rel="noopener noreferrer nofollow ugc"
                                className="btn"
                              >
                                进店 ↗
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {shops.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: 32 }} className="muted">
                        当前平台下暂无匹配商家，请调整搜索或库存筛选
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          {!loading && !loadFailed && activeView !== 'catalog' && resultTotal > 0 && (
            <div className="pager">
              <span>共 <b className="mono">{resultTotal.toLocaleString('zh-CN')}</b> {activeView === 'merchants' ? '家商家' : '条报价'}</span>
              <div className="page-controls">
                <button type="button" className="btn" disabled={page <= 1}
                  onClick={() => updateParams({ page: String(page - 1) })}>
                  上一页
                </button>
                <span className="mono">{page} / {pageCount}</span>
                <button type="button" className="btn" disabled={page >= pageCount}
                  onClick={() => updateParams({ page: String(page + 1) })}>
                  下一页
                </button>
              </div>
            </div>
          )}
        </section>

        {geoFaqs.length > 0 && (
          <section className="geo-faq-panel" aria-label="行情说明与常见问题">
            <h2>{isCategoryDetail ? `${currentCatMeta?.name ?? activeCat} 行情说明与常见问题` : `${activePlatformMeta?.name} 频道常见问答`}</h2>
            <div className="geo-faq-list">
              {geoFaqs.map((item) => (
                <article className="geo-faq-item" key={item.q}>
                  <h3>{item.q}</h3>
                  <p>{item.a}</p>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
