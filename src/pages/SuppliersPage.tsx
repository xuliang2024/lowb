import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatTime, publicApi } from '../api'
import type { PublicSupplier, PublicSupplierDetail } from '../api'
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

const PLATFORM_LABEL: Record<string, string> = {
  self_hosted: '独立供货站',
  tg_channel: 'TG 批发/补货频道',
  tg_bot: 'TG 发卡机器人',
  tg_seller: '高频源头货源',
}

const SUPPLIER_PLATFORM_OPTIONS: readonly SelectOption[] = [
  { value: '', label: '全部渠道类型' },
  { value: 'self_hosted', label: '独立供货站' },
  { value: 'tg_channel', label: 'TG 批发/补货频道' },
  { value: 'tg_bot', label: 'TG 发卡机器人' },
  { value: 'tg_seller', label: '高频源头货源' },
]

export function SuppliersPage() {
  const { openSubmitModal } = useSubmitModal()
  const [q, setQ] = useState('')
  const [platform, setPlatform] = useState('')
  const [items, setItems] = useState<PublicSupplier[]>([])
  const [total, setTotal] = useState(0)

  useEffect(() => {
    publicApi
      .suppliers({ q, platform, page_size: 48 })
      .then((res) => {
        setItems(res.items)
        setTotal(res.total)
      })
      .catch(() => setItems([]))
  }, [q, platform])

  const listSeo = useMemo(
    () => ({
      title: `货源供应商目录${total > 0 ? `（共 ${total.toLocaleString('zh-CN')} 家）` : ''}· 公开批发频道与发卡渠道 · ${SITE_NAME}`,
      description: '汇集独立自建供货站、TG 专职批发补货频道、自助发卡机器人与去重折叠后的高频源头供货渠道。',
      canonicalPath: '/suppliers',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: '货源供应商目录',
          url: buildCanonicalUrl('/suppliers'),
          inLanguage: 'zh-CN',
        },
        buildBreadcrumbJsonLd([
          { name: '首页', path: '/' },
          { name: '货源供应商', path: '/suppliers' },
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
            <span className="kicker">VERIFIED SUPPLIER CHANNELS</span>
            <h1>货源供应商目录（共 {total} 家）</h1>
            <p className="muted" style={{ margin: 0 }}>
              汇集独立自建供货站、TG 专职批发补货频道、自助发卡机器人与去重折叠后的高频源头供货渠道。
            </p>
          </div>
          <button type="button" className="btn" onClick={() => openSubmitModal('supplier')}>
            + 提交货源收录
          </button>
        </div>
        <div className="filter-bar">
          <input
            type="search"
            placeholder="搜索供应商名称或域名…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <SelectMenu
            ariaLabel="渠道类型"
            value={platform}
            options={SUPPLIER_PLATFORM_OPTIONS}
            onChange={setPlatform}
            icon="filter"
            size="md"
            minMenuWidth={188}
          />
        </div>
      </section>

      <div className="card-grid">
        {items.map((s) => (
          <article key={s.id} className="entity-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Link to={`/suppliers/${encodeURIComponent(s.id)}`} style={{ fontWeight: 700, fontSize: 15, color: 'var(--text)' }}>
                {s.name}
              </Link>
              <span className="pill amber">{PLATFORM_LABEL[s.platform] ?? s.platform}</span>
            </div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {s.contacts.map((c, i) => (
                <span key={i} className="pill sky">
                  {c.contact_type === 'wechat' ? `微信: ${c.contact_value}` : c.contact_value}
                </span>
              ))}
              {s.tags.slice(0, 3).map((t) => (
                <span key={t} className="pill muted">
                  {t}
                </span>
              ))}
            </div>
            <div className="muted" style={{ fontSize: 12 }}>
              近 30 天报价活跃度：<b className="mono">{s.mention_count_30d}</b> · 最近活跃：{formatTime(s.last_seen_at)}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 'auto', alignItems: 'center' }}>
              <Link to={`/suppliers/${encodeURIComponent(s.id)}`} className="btn" style={{ flex: 1 }}>
                查看活跃趋势
              </Link>
              <FavoriteButton targetType="supplier" targetId={s.id} size="sm" showLabel={false} />
              {s.url && (
                <a href={s.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="btn primary">
                  前往 ↗
                </a>
              )}
            </div>
          </article>
        ))}
      </div>
    </>
  )
}

export function SupplierDetailPage() {
  const { supplierId } = useParams()
  const [data, setData] = useState<PublicSupplierDetail | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!supplierId) return
    publicApi
      .supplierDetail(supplierId, 30)
      .then(setData)
      .catch((e) => setErr(e instanceof Error ? e.message : '加载失败'))
  }, [supplierId])

  const detailSeo = useMemo(() => {
    const canonicalPath = supplierId ? `/suppliers/${encodeURIComponent(supplierId)}` : '/suppliers'
    if (err) {
      return {
        title: `供应商未找到 (404) · ${SITE_NAME}`,
        description: '该货源供应商档案不存在或暂未公开，请返回 Lowb.cc 货源供应商目录。',
        canonicalPath,
        robots: 'noindex, nofollow',
      }
    }
    if (!data) {
      return {
        title: `货源供应商档案 · ${SITE_NAME}`,
        description: '查看公开货源供应商渠道信息与近 30 天报价活跃度趋势。',
        canonicalPath,
      }
    }
    const { supplier: sup } = data
    const plabel = PLATFORM_LABEL[sup.platform] ?? sup.platform
    const desc = `${sup.name}（${plabel}）近 30 天公开报价活跃度 ${sup.mention_count_30d}，提供脱敏后的公开渠道与活跃趋势追踪。`
    return {
      title: `${sup.name} · ${plabel}公开档案 · ${SITE_NAME}`,
      description: desc,
      canonicalPath,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name: sup.name,
          url: buildCanonicalUrl(canonicalPath),
          description: desc,
        },
        buildBreadcrumbJsonLd([
          { name: '首页', path: '/' },
          { name: '货源供应商', path: '/suppliers' },
          { name: sup.name, path: canonicalPath },
        ]),
      ],
    }
  }, [supplierId, err, data])
  usePageSeo(detailSeo)

  if (err) {
    return (
      <section className="panel">
        <p className="muted">{err}</p>
        <Link to="/suppliers" className="btn">
          返回供应商目录
        </Link>
      </section>
    )
  }
  if (!data) return <section className="panel muted">正在加载货源供应商档案…</section>

  const { supplier, daily_stats } = data

  return (
    <>
      <div className="breadcrumb">
        <Link to="/">首页</Link>
        <span>/</span>
        <Link to="/suppliers">货源供应商</Link>
        <span>/</span>
        <b>{supplier.name}</b>
      </div>

      <section className="hero-card">
        <div className="hero-row">
          <div>
            <span className="kicker">{PLATFORM_LABEL[supplier.platform] ?? 'SUPPLIER'}</span>
            <h1>{supplier.name}</h1>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {supplier.contacts.map((c, i) => (
                <span key={i} className="pill sky">
                  {c.contact_type}: {c.contact_value}
                </span>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <FavoriteButton targetType="supplier" targetId={supplier.id} size="md" />
            {supplier.url && (
              <a href={supplier.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="btn primary">
                打开公开入口 ↗
              </a>
            )}
          </div>
        </div>
      </section>

      <EntityBarChart points={daily_stats} metric="mention_count" title="近 30 天公开报价活跃度趋势" />
    </>
  )
}

export function LegalPage({ mode }: { mode: 'terms' | 'privacy' }) {
  const heading = mode === 'terms' ? '采购须知与免责声明' : '隐私声明'
  const canonicalPath = mode === 'terms' ? '/terms' : '/privacy'
  const legalSeo = useMemo(
    () => ({
      title: `${heading} · ${SITE_NAME}`,
      description:
        mode === 'terms'
          ? 'Lowb.cc 行情采购须知与免责声明：本站仅聚合公开渠道商品报价与中转站状态，不参与交易、代收款或担保。'
          : 'Lowb.cc 行情隐私声明：本站不建立个人用户画像，不展示私人聊天记录或未公开个人账号信息。',
      canonicalPath,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: heading,
          url: buildCanonicalUrl(canonicalPath),
        },
        buildBreadcrumbJsonLd([
          { name: '首页', path: '/' },
          { name: heading, path: canonicalPath },
        ]),
      ],
    }),
    [heading, mode, canonicalPath],
  )
  usePageSeo(legalSeo)

  return (
    <section className="panel">
      <h1>{heading}</h1>
      {mode === 'terms' ? (
        <div className="muted" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p>1. 本站仅聚合公开渠道的自助小店商品报价、API 中转站可达性探测结果与公开货源渠道信息，不参与任何交易、代收款或担保。</p>
          <p>2. 商品价格、库存与中转站状态为定时采集的历史与近实时快照，实际交付条款、质保与售后请以原供应方页面说明为准。</p>
          <p>3. 如发现错误收录或涉及侵权的公开站点，请联系站点管理员下架屏蔽。</p>
        </div>
      ) : (
        <div className="muted" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p>1. 本站不建立个人用户画像，不展示私人聊天记录、群组内部消息或未公开个人账号信息。</p>
          <p>2. 公开目录仅呈现经脱敏与审核后的商家站点、公开频道、公开机器人与标准化商品行情数据。</p>
        </div>
      )}
    </section>
  )
}
