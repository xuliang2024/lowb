import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatPrice, formatTime, publicApi } from '../api'
import type { PublicChangeEvent } from '../api'
import {
  SITE_NAME,
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  usePageSeo,
} from '../lib/seo'

const KIND_TABS = [
  { key: 'all', label: '全部异动' },
  { key: 'price_drop', label: '降价榜' },
  { key: 'restock', label: '补货雷达' },
  { key: 'first_seen', label: '最新上架' },
  { key: 'price_up', label: '涨价预警' },
  { key: 'out_of_stock', label: '刚刚售罄' },
]

export function ChangesPage() {
  const [kind, setKind] = useState('all')
  const [events, setEvents] = useState<PublicChangeEvent[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    publicApi
      .changes({ kind, limit: 80 })
      .then(setEvents)
      .catch(() => setEvents([]))
      .finally(() => setLoading(false))
  }, [kind])

  const seoConfig = useMemo(
    () => ({
      title: `实时价格与库存异动追踪 · ${SITE_NAME}`,
      description: '按 Change-Only 实时捕获各自助小店调价降价、缺货补货、新品上架与下架动态，第一时间发现降价捡漏机会。',
      canonicalPath: '/changes',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: '价格与库存实时异动追踪',
          url: buildCanonicalUrl('/changes'),
          inLanguage: 'zh-CN',
        },
        buildBreadcrumbJsonLd([
          { name: '首页', path: '/' },
          { name: '价格异动', path: '/changes' },
        ]),
      ],
    }),
    [],
  )
  usePageSeo(seoConfig)

  return (
    <>
      <section className="hero-card">
        <span className="kicker">REALTIME MARKET RADAR</span>
        <h1>价格与库存历史异动追踪</h1>
        <p className="muted" style={{ margin: 0 }}>
          按 Change-Only 实时捕获各小店调价、缺货补货、新品上架与下架动态。
        </p>
        <div className="chip-list" style={{ marginTop: 14 }}>
          {KIND_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`chip${kind === t.key ? ' active' : ''}`}
              onClick={() => setKind(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>异动类型</th>
                <th>商品</th>
                <th>分类</th>
                <th>价格 / 涨跌幅</th>
                <th>库存变化</th>
                <th>来源小店</th>
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => {
                const isDrop = ev.change_type === 'price_change' && (ev.price_delta_pct ?? 0) < 0
                const isUp = ev.change_type === 'price_change' && (ev.price_delta_pct ?? 0) > 0
                const isOffShelf = ev.change_type === 'status_change' && ev.new_availability === 'missing'
                const isRelisted =
                  ev.change_type === 'status_change' &&
                  ev.old_availability === 'missing' &&
                  ev.new_availability === 'active'
                const priceChanged =
                  ev.old_price !== null &&
                  ev.new_price !== null &&
                  Math.abs(ev.new_price - ev.old_price) >= 0.0001
                const showPricePct =
                  priceChanged && ev.price_delta_pct !== null && ev.price_delta_pct !== 0
                const stockChanged = ev.old_stock !== null && ev.old_stock !== ev.new_stock
                return (
                  <tr key={ev.id}>
                    <td className="mono muted" style={{ fontSize: 12 }}>
                      {formatTime(ev.observed_at)}
                    </td>
                    <td>
                      {isDrop ? (
                        <span className="pill green">降价</span>
                      ) : isUp ? (
                        <span className="pill red">涨价</span>
                      ) : ev.change_type === 'restock' ? (
                        <span className="pill sky">补货</span>
                      ) : ev.change_type === 'out_of_stock' ? (
                        <span className="pill amber">售罄</span>
                      ) : ev.change_type === 'first_seen' ? (
                        <span className="pill muted">上新</span>
                      ) : isOffShelf ? (
                        <span className="pill muted">已下架</span>
                      ) : isRelisted ? (
                        <span className="pill sky">重新上架</span>
                      ) : (
                        <span className="pill muted">状态变更</span>
                      )}
                    </td>
                    <td style={{ maxWidth: 320 }}>
                      <Link to={`/products/${encodeURIComponent(ev.product_id)}`} style={{ fontWeight: 600 }}>
                        {ev.product_name}
                      </Link>
                    </td>
                    <td style={{ fontSize: 12 }}>
                      <Link to={`/categories/${encodeURIComponent(ev.category_code)}`}>{ev.category_name}</Link>
                    </td>
                    <td className="mono">
                      {priceChanged ? `${formatPrice(ev.old_price, ev.currency)} → ` : ''}
                      <b>{formatPrice(ev.new_price, ev.currency)}</b>
                      {showPricePct && (
                        <span
                          style={{
                            marginLeft: 6,
                            color: (ev.price_delta_pct ?? 0) < 0 ? 'var(--green)' : 'var(--red)',
                            fontWeight: 600,
                          }}
                        >
                          {(ev.price_delta_pct ?? 0) > 0 ? '+' : ''}
                          {ev.price_delta_pct}%
                        </span>
                      )}
                    </td>
                    <td className="mono">
                      {stockChanged ? `${ev.old_stock} → ` : ''}
                      {ev.new_stock !== null ? ev.new_stock : '—'}
                    </td>
                    <td>
                      <Link to={`/shops/${encodeURIComponent(ev.entity_id)}`}>{ev.shop_name}</Link>
                    </td>
                  </tr>
                )
              })}
              {!loading && events.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 28 }} className="muted">
                    当前筛选下暂无异动记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
