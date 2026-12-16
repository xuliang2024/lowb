import { Link, useNavigate } from 'react-router-dom'
import { formatPrice } from '../api'
import type { PublicCatalogCategory } from '../api'
import { MiniTrendSparkline } from './Charts'
import { PlatformIcon } from './PlatformNav'

export function StockRatio({ available, total }: { available: number; total: number }) {
  const ratio = total ? Math.min(100, Math.round((available / total) * 100)) : 0
  return (
    <div className="stock-ratio mono">
      <div><b>{available.toLocaleString('zh-CN')}</b> / {total.toLocaleString('zh-CN')}</div>
      <div className="stock-bar" title={`有货占比 ${ratio}%`}>
        <div style={{ width: `${ratio}%` }} />
      </div>
    </div>
  )
}

function CatalogRow({ cat }: { cat: PublicCatalogCategory }) {
  const navigate = useNavigate()
  const href = `/categories/${encodeURIComponent(cat.code)}`
  const deliveries = cat.top_deliveries.join(' · ') || cat.group
  const shortDeliveries = cat.top_deliveries
    .map((name) => name.split(' / ')[0])
    .join('、')
  const offer = cat.best_offer
  return (
    <tr className="catalog-row" onClick={() => navigate(href)}>
      <td className="category-cell">
        <div className="category-info">
          <PlatformIcon id={cat.platform_key} />
          <div>
            <Link to={href} className="category-name" onClick={(e) => e.stopPropagation()}>
              {cat.name}
            </Link>
            <div className="secondary-text truncate" title={deliveries}>
              {cat.shop_count} 家店 · {shortDeliveries || cat.group}
            </div>
          </div>
        </div>
      </td>
      <td className="minimum-cell">
        <strong className="price-main mono">{formatPrice(cat.min_price)}</strong>
        {cat.in_stock_count > 0 ? (
          <span className="stock-status">有货<span className="card-label">最低价</span></span>
        ) : (
          <span className="stock-status sold-out">暂缺</span>
        )}
      </td>
      <td className="warranty-cell mono">
        <span className="card-label">质保最低价</span>
        <b>{formatPrice(cat.warranty_min_price)}</b>
        <div className="secondary-text">中位 {formatPrice(cat.median_price)}</div>
      </td>
      <td className="trend-cell">
        <span className="card-label">近 7 天走势</span>
        <MiniTrendSparkline points={cat.trend_7d} deltaPct={cat.trend_delta_pct} />
      </td>
      <td className="stock-cell">
        <span className="card-label">有货 / 报价</span>
        <StockRatio available={cat.in_stock_count} total={cat.count} />
      </td>
      <td className="channel-cell">
        <div className="channel-info">
          {offer ? (
            <div>
              <span className="card-label">最低价渠道</span>
              <Link
                to={`/shops/${encodeURIComponent(offer.entity_id)}`}
                className="channel-name truncate"
                title={offer.shop_name}
                onClick={(e) => e.stopPropagation()}
              >
                {offer.shop_name}
              </Link>
              <span className="secondary-text truncate" title={offer.product_name}>{offer.product_name}</span>
            </div>
          ) : <span className="muted">暂无渠道</span>}
          <svg className="line-icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </div>
      </td>
    </tr>
  )
}

export function CatalogTable({ rows }: { rows: PublicCatalogCategory[] }) {
  return (
    <table className="data-table market-table catalog-table" aria-label="标准分类报价">
      <thead>
        <tr>
          <th>标准分类</th>
          <th>有货最低价</th>
          <th>质保最低价 / 中位价</th>
          <th>近 7 天走势</th>
          <th>有货 / 报价</th>
          <th>最低价渠道</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((cat) => <CatalogRow key={cat.code} cat={cat} />)}
      </tbody>
    </table>
  )
}
