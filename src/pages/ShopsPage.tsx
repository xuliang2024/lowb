import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatPrice, formatTime, publicApi } from '../api'
import type { PublicShop, PublicShopDetail } from '../api'
import { EntityBarChart } from '../components/Charts'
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

const SHOP_SORT_OPTIONS: readonly SelectOption[] = [
  { value: 'recent', label: '默认 · 最近活跃' },
  { value: 'sales_7d', label: '近 7 日热销榜' },
  { value: 'sales_today', label: '今日热销榜' },
  { value: 'total_sales', label: '累计成交总榜' },
  { value: 'products', label: '在售商品最多' },
]

export function ShopsPage() {
  const { openSubmitModal } = useSubmitModal()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('recent')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<PublicShop[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)

  useEffect(() => {
    publicApi
      .shops({ q, sort, page, page_size: 24 })
      .then((res) => {
        setItems(res.items)
        setTotal(res.total)
        setTotalPages(res.total_pages)
      })
      .catch(() => setItems([]))
  }, [q, sort, page])

  const listSeo = useMemo(
    () => ({
      title: `自助小店榜${total > 0 ? `（共 ${total.toLocaleString('zh-CN')} 家）` : ''}· 销量排行与在售目录 · ${SITE_NAME}`,
      description: '聚合公开渠道持续同步的链动小铺与独立发卡商城，支持按近 7 日热销与在售商品排序，查看单店销量曲线与保证金履历。',
      canonicalPath: '/shops',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: '自助小店榜',
          url: buildCanonicalUrl('/shops'),
          inLanguage: 'zh-CN',
        },
        buildBreadcrumbJsonLd([
          { name: '首页', path: '/' },
          { name: '小店榜', path: '/shops' },
        ]),
      ],
    }),
    [total],
  )
  usePageSeo(listSeo)

  return (
    <>
      <section className="hero-card">
        <div className="hero-row" style={{ marginBottom: 12 }}>
          <div>
            <span className="kicker">SELF-SERVICE SHOPS</span>
            <h1>自助小店榜（共 {total} 家）</h1>
            <p className="muted" style={{ margin: 0 }}>
              聚合公开渠道持续同步的链动小铺与独立发卡商城，支持按销量变化排行，点击查看单店销量曲线、商品目录与 30 天在售趋势。
            </p>
          </div>
          <button type="button" className="btn" onClick={() => openSubmitModal('shop')}>
            + 提交小店收录
          </button>
        </div>
        <div className="filter-bar">
          <input
            type="search"
            placeholder="搜索小店名称或域名…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPage(1)
            }}
          />
          <SelectMenu
            ariaLabel="小店排序方式"
            value={sort}
            options={SHOP_SORT_OPTIONS}
            onChange={(next) => {
              setSort(next)
              setPage(1)
            }}
            icon="sort"
            size="md"
            minMenuWidth={184}
          />
        </div>
      </section>

      <div className="card-grid">
        {items.map((s) => (
          <article key={s.id} className="entity-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <Link to={`/shops/${encodeURIComponent(s.id)}`} style={{ fontWeight: 700, fontSize: 15, color: 'var(--text)' }}>
                {s.name}
              </Link>
              <span className="pill sky">{s.platform}</span>
            </div>
            <div className="muted mono" style={{ fontSize: 12 }}>
              {s.hostname}
            </div>
            <div style={{ display: 'flex', gap: 14, fontSize: 13, flexWrap: 'wrap' }} className="mono">
              <span>
                在售 <b>{s.product_count}</b>
              </span>
              <span>
                有货 <b>{s.in_stock_count}</b>
              </span>
              <span>
                起价 <b>{formatPrice(s.min_price)}</b>
              </span>
            </div>
            {(s.total_sales !== null || s.sales_7d > 0 || s.est_stock_sold_7d > 0) && (
              <div style={{ display: 'flex', gap: 8, fontSize: 12, flexWrap: 'wrap', alignItems: 'center' }} className="mono">
                {s.total_sales !== null && (
                  <span className="pill">累计成交 {s.total_sales.toLocaleString('zh-CN')}</span>
                )}
                {s.sales_today > 0 && <span className="pill green">今日 +{s.sales_today}</span>}
                {s.sales_7d > 0 && <span className="pill sky">7日 +{s.sales_7d}</span>}
                {s.total_sales === null && s.est_stock_sold_7d > 0 && (
                  <span className="pill amber">7日估算售出 {s.est_stock_sold_7d} 件</span>
                )}
              </div>
            )}
            <div className="muted" style={{ fontSize: 12 }}>
              最近同步：{formatTime(s.last_synced_at)}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 'auto', alignItems: 'center' }}>
              <Link to={`/shops/${encodeURIComponent(s.id)}`} className="btn" style={{ flex: 1 }}>
                查看销量与商品
              </Link>
              <FavoriteButton targetType="shop" targetId={s.id} size="sm" showLabel={false} />
              {s.url && (
                <a href={s.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="btn primary">
                  进店 ↗
                </a>
              )}
            </div>
          </article>
        ))}
      </div>

      {totalPages > 1 && (
        <div className="pager">
          <span>共 {total} 家小店</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              上一页
            </button>
            <span className="mono">
              {page} / {totalPages}
            </span>
            <button type="button" className="btn" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              下一页
            </button>
          </div>
        </div>
      )}
    </>
  )
}

export function ShopDetailPage() {
  const { shopId } = useParams()
  const [data, setData] = useState<PublicShopDetail | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!shopId) return
    publicApi
      .shopDetail(shopId, 30)
      .then(setData)
      .catch((e) => setErr(e instanceof Error ? e.message : '加载失败'))
  }, [shopId])

  const detailSeo = useMemo(() => {
    const canonicalPath = shopId ? `/shops/${encodeURIComponent(shopId)}` : '/shops'
    if (err) {
      return {
        title: `小店未找到 (404) · ${SITE_NAME}`,
        description: '该小店档案不存在或暂未公开，请返回 Lowb.cc 小店榜浏览其他活跃商家。',
        canonicalPath,
        robots: 'noindex, nofollow',
      }
    }
    if (!data) {
      return {
        title: `自助小店档案 · ${SITE_NAME}`,
        description: '查看公开自助小店的销量趋势、保证金与全部在售商品报价目录。',
        canonicalPath,
      }
    }
    const { shop: sh } = data
    const desc = `${sh.name}（${sh.hostname}）共收录在售商品 ${sh.product_count} 件（有货 ${sh.in_stock_count} 件），最低报价 ${formatPrice(sh.min_price)}${sh.total_sales !== null ? `，累计成交 ${sh.total_sales.toLocaleString('zh-CN')} 单` : ''}${sh.deposit_money ? `，保证金 ¥${sh.deposit_money}` : ''}。`
    return {
      title: `${sh.name} · 在售商品目录与销量履历 · ${SITE_NAME}`,
      description: desc,
      canonicalPath,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'Store',
          name: sh.name,
          url: buildCanonicalUrl(canonicalPath),
          ...(sh.url ? { sameAs: sh.url } : {}),
          description: desc,
        },
        buildBreadcrumbJsonLd([
          { name: '首页', path: '/' },
          { name: '小店榜', path: '/shops' },
          { name: sh.name, path: canonicalPath },
        ]),
      ],
    }
  }, [shopId, err, data])
  usePageSeo(detailSeo)

  if (err) {
    return (
      <section className="panel">
        <p className="muted">{err}</p>
        <Link to="/shops" className="btn">
          返回小店榜
        </Link>
      </section>
    )
  }
  if (!data) return <section className="panel muted">正在加载小店档案…</section>

  const { shop, daily_stats, products } = data
  const hasOfficialSales =
    shop.total_sales !== null || daily_stats.some((d) => d.total_sales !== null || d.daily_sales > 0)

  return (
    <>
      <div className="breadcrumb">
        <Link to="/">首页</Link>
        <span>/</span>
        <Link to="/shops">小店榜</Link>
        <span>/</span>
        <b>{shop.name}</b>
      </div>

      <section className="hero-card">
        <div className="hero-row">
          <div>
            <span className="kicker">SHOP PROFILE</span>
            <h1>{shop.name}</h1>
            <p className="muted mono" style={{ margin: 0 }}>
              {shop.hostname} · 在售 {shop.product_count} 件 · 有货 {shop.in_stock_count} 件 · 最近同步{' '}
              {formatTime(shop.last_synced_at)}
              {shop.deposit_money !== null && shop.deposit_money > 0 ? ` · 保证金 ¥${shop.deposit_money}` : ''}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <FavoriteButton targetType="shop" targetId={shop.id} size="md" />
            {shop.url && (
              <a href={shop.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="btn primary">
                打开原小店 ↗
              </a>
            )}
          </div>
        </div>

        <div className="stats-row" style={{ marginTop: 14 }}>
          <div className="stat-box">
            <span className="muted">累计成交</span>
            <strong className="mono">
              {shop.total_sales !== null ? `${shop.total_sales.toLocaleString('zh-CN')} 单` : '—'}
            </strong>
          </div>
          <div className="stat-box">
            <span className="muted">今日新增销量</span>
            <strong className="mono" style={{ color: shop.sales_today > 0 ? '#059669' : undefined }}>
              {shop.sales_today > 0 ? `+${shop.sales_today}` : '0'}
            </strong>
          </div>
          <div className="stat-box">
            <span className="muted">近 7 日销量</span>
            <strong className="mono">
              {shop.sales_7d > 0 ? `+${shop.sales_7d.toLocaleString('zh-CN')} 单` : '0'}
            </strong>
          </div>
          <div className="stat-box">
            <span className="muted">近 30 日销量</span>
            <strong className="mono">
              {shop.sales_30d > 0 ? `+${shop.sales_30d.toLocaleString('zh-CN')} 单` : '0'}
            </strong>
          </div>
          {shop.est_stock_sold_7d > 0 && (
            <div className="stat-box">
              <span className="muted">7日库存扣减估算</span>
              <strong className="mono">{shop.est_stock_sold_7d.toLocaleString('zh-CN')} 件</strong>
            </div>
          )}
        </div>
      </section>

      <EntityBarChart
        points={daily_stats}
        metric={hasOfficialSales ? 'daily_sales' : 'est_stock_sold'}
        title={hasOfficialSales ? '小店每日新增成交单数变化趋势' : '小店每日库存扣减估算销量趋势'}
      />

      <EntityBarChart points={daily_stats} metric="active_products" title="小店在售 SKU 数量历史趋势" />

      <section className="panel">
        <h2>在售商品列表（{products.length}）</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>商品</th>
                <th>分类</th>
                <th>价格</th>
                <th>库存</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link to={`/products/${encodeURIComponent(p.id)}`} style={{ fontWeight: 600 }}>
                      {p.name}
                    </Link>
                  </td>
                  <td style={{ fontSize: 12 }}>{p.category_name}</td>
                  <td className="mono" style={{ fontWeight: 600 }}>
                    {formatPrice(p.price, p.currency)}
                  </td>
                  <td className="mono">
                    {p.stock_status === 'available'
                      ? `有货 (${p.stock_count})`
                      : p.stock_status === 'out_of_stock'
                        ? '缺货'
                        : '未知'}
                  </td>
                  <td>
                    <Link to={`/products/${encodeURIComponent(p.id)}`} className="btn" style={{ padding: '4px 10px', fontSize: 12 }}>
                      查看价格历史
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
