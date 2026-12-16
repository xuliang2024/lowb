import type { CategoryTrendPoint, EntityDailyPoint, ProductHistoryPoint, PublicTrendMiniPoint } from '../api'
import { formatPrice, formatTime } from '../api'

/** 单品价格历史折线图 */
export function ProductPriceChart({
  history,
  currency = 'CNY',
}: {
  history: ProductHistoryPoint[]
  currency?: string
}) {
  const valid = history.filter((h) => h.new_price !== null)
  if (valid.length === 0) {
    return (
      <div className="chart-card muted">
        暂无历史价格记录，系统会在后续每次调价与库存变化时自动沉淀趋势点。
      </div>
    )
  }

  const prices = valid.map((v) => v.new_price as number)
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  const span = max - min || 1
  const w = 760
  const h = 180
  const padX = 28
  const padY = 20

  const pts = valid.map((v, idx) => {
    const x =
      valid.length === 1 ? w / 2 : padX + (idx / (valid.length - 1)) * (w - padX * 2)
    const y = h - padY - (((v.new_price as number) - min) / span) * (h - padY * 2)
    return { x, y, price: v.new_price as number, at: v.observed_at, type: v.change_type }
  })
  const line = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const area = `${pts[0].x.toFixed(1)},${h - padY} ${line} ${pts[pts.length - 1].x.toFixed(1)},${h - padY}`

  return (
    <div className="chart-card">
      <div className="chart-head">
        <strong>历史价格变化曲线（近 {valid.length} 个变动点）</strong>
        <span className="mono muted">
          历史最低 {formatPrice(min, currency)} · 历史最高 {formatPrice(max, currency)}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 180, display: 'block' }}>
        <polygon points={area} fill="rgba(37, 99, 235, 0.08)" />
        <polyline
          fill="none"
          stroke="#2563eb"
          strokeWidth="2.4"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={line}
        />
        {pts.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="4" fill="#2563eb" stroke="#fff" strokeWidth="1.5">
            <title>{`${formatTime(p.at)} · ${formatPrice(p.price, currency)}`}</title>
          </circle>
        ))}
      </svg>
    </div>
  )
}

/** 品类 30 天行情双曲线（中位价 + 最低价） */
export function CategoryTrendChart({ points }: { points: CategoryTrendPoint[] }) {
  const valid = points.filter((p) => p.min_price !== null || p.median_price !== null)
  if (valid.length === 0) {
    return (
      <div className="chart-card muted">
        品类行情日快照积累中，每日聚合后自动展示最低价与中位价趋势。
      </div>
    )
  }

  const allPrices = valid.flatMap((p) =>
    [p.min_price, p.median_price].filter((v): v is number => v !== null),
  )
  const min = Math.min(...allPrices)
  const max = Math.max(...allPrices)
  const span = max - min || 1
  const w = 760
  const h = 160
  const padX = 24
  const padY = 18

  const toCoords = (getter: (p: CategoryTrendPoint) => number | null) =>
    valid
      .map((p, idx) => {
        const val = getter(p)
        if (val === null) return null
        const x =
          valid.length === 1 ? w / 2 : padX + (idx / (valid.length - 1)) * (w - padX * 2)
        const y = h - padY - ((val - min) / span) * (h - padY * 2)
        return { x, y, val, date: p.stat_date, count: p.product_count }
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)

  const medPts = toCoords((p) => p.median_price)
  const minPts = toCoords((p) => p.min_price)
  const latest = valid[valid.length - 1]

  return (
    <div className="chart-card">
      <div className="chart-head">
        <strong>品类历史行情走势（近 {valid.length} 天）</strong>
        <span className="mono muted">
          最新中位价 {formatPrice(latest.median_price)} · 最低价 {formatPrice(latest.min_price)} · 在售{' '}
          {latest.product_count} 件
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', maxHeight: 160, display: 'block' }}>
        {medPts.length > 0 && (
          <polyline
            fill="none"
            stroke="#2563eb"
            strokeWidth="2.4"
            points={medPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
          />
        )}
        {minPts.length > 0 && (
          <polyline
            fill="none"
            stroke="#059669"
            strokeWidth="2"
            strokeDasharray="5 4"
            points={minPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
          />
        )}
        {medPts.map((p, i) => (
          <circle key={`m-${i}`} cx={p.x} cy={p.y} r="3.2" fill="#2563eb">
            <title>{`${p.date} 中位价 ¥${p.val.toFixed(2)}（在售 ${p.count}）`}</title>
          </circle>
        ))}
        {minPts.map((p, i) => (
          <circle key={`l-${i}`} cx={p.x} cy={p.y} r="3" fill="#059669">
            <title>{`${p.date} 最低价 ¥${p.val.toFixed(2)}`}</title>
          </circle>
        ))}
      </svg>
      <div style={{ display: 'flex', gap: 16, fontSize: 12, marginTop: 6 }} className="muted">
        <span>
          <i style={{ color: '#2563eb' }}>━━</i> 中位价
        </span>
        <span>
          <i style={{ color: '#059669' }}>╌╌</i> 最低价
        </span>
      </div>
    </div>
  )
}

/** 中转站 30 天在线可用率心跳条 */
export function RelayHeartbeatStrip({ days }: { days: EntityDailyPoint[] }) {
  if (days.length === 0) {
    return (
      <div className="hb-strip" title="尚无探测心跳数据">
        {Array.from({ length: 14 }).map((_, i) => (
          <div key={i} className="hb-bar empty" />
        ))}
      </div>
    )
  }
  return (
    <div className="hb-strip">
      {days.slice(-30).map((d) => {
        const pct = d.uptime_pct ?? 0
        const cls = d.probe_total === 0 ? 'empty' : pct >= 95 ? 'ok' : pct >= 50 ? 'warn' : 'err'
        return (
          <div
            key={d.stat_date}
            className={`hb-bar ${cls}`}
            title={`${d.stat_date} · 可用率 ${pct}% (${d.probe_ok}/${d.probe_total}) · 延迟 ${d.avg_latency_ms}ms`}
          />
        )
      })}
    </div>
  )
}

/** 实体日柱状图（小店销量变化 / 在售 SKU / 供应商提及活跃度） */
export function EntityBarChart({
  points,
  metric,
  title,
}: {
  points: EntityDailyPoint[]
  metric: 'active_products' | 'mention_count' | 'avg_latency_ms' | 'daily_sales' | 'est_stock_sold'
  title: string
}) {
  if (points.length === 0) {
    return <div className="chart-card muted">暂无历史趋势数据，每日快照生成后自动呈现。</div>
  }
  const vals = points.map((p) => p[metric] ?? 0)
  const max = Math.max(...vals, 1)
  const totalSum = vals.reduce((a, b) => a + b, 0)
  const isSales = metric === 'daily_sales' || metric === 'est_stock_sold'
  const barColor =
    metric === 'daily_sales'
      ? '#059669'
      : metric === 'est_stock_sold'
        ? '#d97706'
        : metric === 'avg_latency_ms'
          ? '#0284c7'
          : '#2563eb'

  return (
    <div className="chart-card">
      <div className="chart-head">
        <strong>{title}</strong>
        <span className="mono muted">
          近 {points.length} 天
          {isSales ? ` · 区间合计 ${totalSum.toLocaleString('zh-CN')} ${metric === 'daily_sales' ? '单' : '件'}` : ''}
        </span>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 110, minWidth: 0, overflowX: 'auto' }}>
        {points.map((p) => {
          const v = p[metric] ?? 0
          const pct = v === 0 ? 4 : Math.max(8, Math.round((v / max) * 100))
          const tip =
            metric === 'avg_latency_ms'
              ? `${p.stat_date} : ${v}ms`
              : metric === 'daily_sales'
                ? `${p.stat_date} · 新增成交 ${v} 单${p.total_sales !== null ? `（累计 ${p.total_sales.toLocaleString('zh-CN')} 单）` : ''}${p.est_stock_sold > 0 ? ` · 库存估算 ${p.est_stock_sold} 件` : ''}`
                : metric === 'est_stock_sold'
                  ? `${p.stat_date} · 库存扣减估算 ${v} 件`
                  : `${p.stat_date} : ${v}`
          return (
            <div
              key={p.stat_date}
              style={{
                flex: 1,
                height: `${pct}%`,
                background: v === 0 && isSales ? '#cbd5e1' : barColor,
                borderRadius: '3px 3px 0 0',
                minWidth: 3,
                opacity: v === 0 && isSales ? 0.55 : 0.88,
              }}
              title={tip}
            />
          )
        })}
      </div>
    </div>
  )
}

/** 目录行情表行内迷你 7 日价格走势 */
export function MiniTrendSparkline({
  points,
  deltaPct,
}: {
  points: PublicTrendMiniPoint[]
  deltaPct: number | null
}) {
  const vals = points
    .map((p) => p.median_price ?? p.min_price)
    .filter((v): v is number => v !== null && v > 0)

  if (vals.length < 2) {
    return (
      <div className="mini-trend">
        <svg viewBox="0 0 64 20" width="64" height="20" aria-hidden="true">
          <line x1="2" y1="10" x2="62" y2="10" stroke="#cbd5e1" strokeWidth="1.8" strokeDasharray="3 3" />
        </svg>
        <span className="muted" style={{ fontSize: 11 }}>
          {vals.length === 1 ? '基线' : '—'}
        </span>
      </div>
    )
  }

  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const span = max - min
  const w = 64
  const h = 20
  const coords = vals.map((v, idx) => {
    const x = 2 + (idx / (vals.length - 1)) * (w - 4)
    const y = span < 0.0001 ? h / 2 : h - 3 - ((v - min) / span) * (h - 6)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const d = deltaPct ?? 0
  const stroke = d < -1 ? '#059669' : d > 1 ? '#dc2626' : '#2563eb'
  const label =
    Math.abs(d) < 0.5 ? '持平' : `${d > 0 ? '+' : ''}${d.toFixed(1)}%`
  const labelColor =
    Math.abs(d) < 0.5 ? 'var(--text-2)' : d < 0 ? 'var(--green)' : 'var(--red)'

  return (
    <div className="mini-trend" title={`近 ${vals.length} 天中位价走势：${label}`}>
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
        <polyline
          fill="none"
          stroke={stroke}
          strokeWidth="1.8"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={coords.join(' ')}
        />
      </svg>
      <span className="mono" style={{ fontSize: 11, fontWeight: 600, color: labelColor }}>
        {label}
      </span>
    </div>
  )
}
