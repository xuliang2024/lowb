import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { formatPrice, formatRelativeTime, formatTime, publicApi } from '../api'
import type { ProductDetailResp, PublicProductComment } from '../api'
import { useAuth } from '../auth'
import { ProductPriceChart } from '../components/Charts'
import { FavoriteButton } from '../components/FavoriteButton'
import {
  SITE_NAME,
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  usePageSeo,
} from '../lib/seo'
import './product-detail.css'

type Sentiment = 'positive' | 'neutral' | 'negative'

const AUTHOR_STORAGE_KEY = 'lowb_comment_author_v1'
const HISTORY_COLLAPSE_LIMIT = 8
const COMMENTS_PAGE_SIZE = 30

const SENTIMENT_META: Record<Sentiment, { label: string; cls: string }> = {
  positive: { label: '推荐', cls: 'green' },
  neutral: { label: '一般', cls: 'muted' },
  negative: { label: '避坑', cls: 'red' },
}

const RATING_TEXT: Record<number, { label: string; tone: 'high' | 'mid' | 'low' }> = {
  5: { label: '5 星 · 非常推荐', tone: 'high' },
  4: { label: '4 星 · 比较靠谱', tone: 'high' },
  3: { label: '3 星 · 中规中矩', tone: 'mid' },
  2: { label: '2 星 · 体验较差', tone: 'low' },
  1: { label: '1 星 · 强烈避坑', tone: 'low' },
}

const QUICK_TAGS: Record<Sentiment, string[]> = {
  positive: ['发货快', '登录稳定', '质保靠谱', '性价比高'],
  neutral: ['发货一般', '基本可用', '描述一致'],
  negative: ['账号易失效', '售后响应慢', '货不对板', '建议避坑'],
}

const CHANGE_TEXT: Record<string, { label: string; cls: string }> = {
  first_seen: { label: '首次收录', cls: 'muted' },
  price_change: { label: '价格变动', cls: 'sky' },
  restock: { label: '补货上架', cls: 'green' },
  out_of_stock: { label: '售罄缺货', cls: 'amber' },
  stock_change: { label: '库存变动', cls: 'muted' },
  status_change: { label: '上下架变更', cls: 'red' },
}

function readSavedAuthor(): string {
  try {
    return window.localStorage.getItem(AUTHOR_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

function saveAuthor(name: string): void {
  try {
    if (name) {
      window.localStorage.setItem(AUTHOR_STORAGE_KEY, name)
    }
  } catch {
    // 忽略隐私模式存储限制
  }
}

function ThumbUpIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 10v12" />
      <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
    </svg>
  )
}

function ThumbDownIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 14V2" />
      <path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z" />
    </svg>
  )
}

function StarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M12 2.4c.42 0 .81.24 1 .62l2.37 4.8 5.3.77c.91.13 1.28 1.25.62 1.89l-3.84 3.74.91 5.28c.15.91-.8 1.6-1.62 1.17L12 18.18l-4.74 2.49c-.82.43-1.77-.26-1.62-1.17l.91-5.28-3.84-3.74c-.66-.64-.29-1.76.62-1.89l5.3-.77L11 3.02c.19-.38.58-.62 1-.62Z" />
    </svg>
  )
}

function LineIcon({ d, className }: { d: string; className?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
}

export function ProductDetailPage() {
  const { productId } = useParams()
  const { user } = useAuth()
  const [data, setData] = useState<ProductDetailResp | null>(null)
  const [error, setError] = useState('')
  const [likeCount, setLikeCount] = useState(0)
  const [dislikeCount, setDislikeCount] = useState(0)
  const [userVote, setUserVote] = useState<'' | 'like' | 'dislike'>('')
  const [voteBusy, setVoteBusy] = useState(false)
  const [voteError, setVoteError] = useState('')

  const [descExpanded, setDescExpanded] = useState(false)
  const [historyExpanded, setHistoryExpanded] = useState(false)

  const [comments, setComments] = useState<PublicProductComment[]>([])
  const [commentTotal, setCommentTotal] = useState(0)
  const [commentPage, setCommentPage] = useState(1)
  const [loadingMore, setLoadingMore] = useState(false)
  const [sentimentFilter, setSentimentFilter] = useState<'all' | Sentiment>('all')

  const [authorName, setAuthorName] = useState(() => readSavedAuthor())
  const [sentiment, setSentiment] = useState<Sentiment>('positive')
  const [rating, setRating] = useState(5)
  const [hoverRating, setHoverRating] = useState(0)
  const [commentText, setCommentText] = useState('')
  const [commentBusy, setCommentBusy] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const [reviewsHighlighted, setReviewsHighlighted] = useState(false)

  const reviewsRef = useRef<HTMLElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const highlightTimerRef = useRef<number | null>(null)

  useEffect(() => {
    if (!productId) return
    setError('')
    setVoteError('')
    setFeedbackMsg(null)
    setDescExpanded(false)
    setHistoryExpanded(false)
    setSentimentFilter('all')
    setCommentPage(1)
    publicApi
      .productDetail(productId, 90)
      .then((res) => {
        setData(res)
        setLikeCount(res.product.like_count ?? 0)
        setDislikeCount(res.product.dislike_count ?? 0)
        setUserVote(res.user_vote ?? '')
        const list = res.comments ?? []
        setComments(list)
        setCommentTotal(Math.max(res.product.comment_count ?? 0, list.length))
        void publicApi.recordProductEvent(productId, 'view').catch(() => undefined)
      })
      .catch((err) => setError(err instanceof Error ? err.message : '加载失败'))
  }, [productId])

  useEffect(() => {
    if (user?.nickname && !authorName) {
      setAuthorName(user.nickname)
    }
  }, [user?.nickname, authorName])

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current)
      }
    }
  }, [])

  const sentimentCounts = useMemo(() => {
    const counts: Record<Sentiment, number> = { positive: 0, neutral: 0, negative: 0 }
    for (const c of comments) {
      if (c.sentiment in counts) {
        counts[c.sentiment] += 1
      }
    }
    return counts
  }, [comments])

  const avgRating = useMemo(() => {
    if (comments.length === 0) return null
    const sum = comments.reduce((acc, c) => acc + Math.max(1, Math.min(5, c.rating)), 0)
    return (sum / comments.length).toFixed(1)
  }, [comments])

  const filteredComments = useMemo(() => {
    if (sentimentFilter === 'all') return comments
    return comments.filter((c) => c.sentiment === sentimentFilter)
  }, [comments, sentimentFilter])

  const seoConfig = useMemo(() => {
    const canonicalPath = productId ? `/products/${encodeURIComponent(productId)}` : '/'
    if (error) {
      return {
        title: `商品暂不可访问 (404) · ${SITE_NAME}`,
        description: '该商品不存在或已下架，请返回 Lowb.cc 行情查看同类实时报价。',
        canonicalPath,
        robots: 'noindex, nofollow',
      }
    }
    if (!data) {
      return {
        title: `商品价格与历史追踪 · ${SITE_NAME}`,
        description: '查看公开小店商品实时价格、库存变化历史与买家真实评价。',
        canonicalPath,
      }
    }
    const { product: prod, shop: sh } = data
    const priceStr = formatPrice(prod.price, prod.currency)
    const stockStr =
      prod.stock_status === 'available'
        ? prod.stock_count !== null
          ? `有货（库存 ${prod.stock_count}）`
          : '有货'
        : prod.stock_status === 'out_of_stock'
          ? '暂时缺货'
          : '库存待确认'
    const desc = `${prod.name} 当前报价 ${priceStr}（${stockStr}），所属分类 ${prod.category_name}，由 ${sh.name} 提供。${prod.description ? prod.description.slice(0, 80) : '支持查看 90 天调价历史与买家避坑评价。'}`
    const availUrl =
      prod.stock_status === 'available'
        ? 'https://schema.org/InStock'
        : prod.stock_status === 'out_of_stock'
          ? 'https://schema.org/OutOfStock'
          : 'https://schema.org/LimitedAvailability'
    const prodSchema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: prod.name,
      sku: prod.id,
      category: prod.category_name,
      description: (prod.description || desc).slice(0, 300),
      url: buildCanonicalUrl(canonicalPath),
      ...(prod.image_url ? { image: prod.image_url } : {}),
      offers: {
        '@type': 'Offer',
        priceCurrency: (prod.currency || 'CNY').toUpperCase(),
        price: Number(prod.price.toFixed(2)),
        availability: availUrl,
        url: buildCanonicalUrl(canonicalPath),
        seller: {
          '@type': 'Organization',
          name: sh.name,
          url: buildCanonicalUrl(`/shops/${encodeURIComponent(sh.id)}`),
        },
      },
      ...(comments.length > 0 && avgRating
        ? {
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: Number(avgRating),
              reviewCount: comments.length,
              bestRating: 5,
              worstRating: 1,
            },
            review: comments.slice(0, 5).map((c) => ({
              '@type': 'Review',
              author: { '@type': 'Person', name: c.author_name || '匿名访客' },
              reviewRating: {
                '@type': 'Rating',
                ratingValue: Math.max(1, Math.min(5, c.rating)),
                bestRating: 5,
                worstRating: 1,
              },
              reviewBody: c.content.slice(0, 300),
            })),
          }
        : {}),
    }
    return {
      title: `${prod.name} · ${priceStr} | ${prod.category_name}比价 · ${SITE_NAME}`,
      description: desc,
      canonicalPath,
      ogType: 'product' as const,
      ogImage: prod.image_url || undefined,
      jsonLd: [
        prodSchema,
        buildBreadcrumbJsonLd([
          { name: '首页', path: '/' },
          { name: prod.category_name, path: `/categories/${encodeURIComponent(prod.category_code)}` },
          { name: prod.name, path: canonicalPath },
        ]),
      ],
    }
  }, [productId, error, data, comments, avgRating])

  usePageSeo(seoConfig)

  function jumpToReviews() {
    reviewsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setReviewsHighlighted(true)
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current)
    }
    highlightTimerRef.current = window.setTimeout(() => setReviewsHighlighted(false), 1600)
    if (comments.length === 0) {
      window.setTimeout(() => textareaRef.current?.focus({ preventScroll: true }), 420)
    }
  }

  async function onVote(target: 'like' | 'dislike') {
    if (!productId || voteBusy) return
    setVoteBusy(true)
    setVoteError('')
    try {
      const nextAction = userVote === target ? 'clear' : target
      const res = await publicApi.voteProduct(productId, nextAction)
      setLikeCount(res.like_count)
      setDislikeCount(res.dislike_count)
      setUserVote(res.user_vote)
    } catch (err) {
      setVoteError(err instanceof Error ? err.message : '表态失败，请稍后重试')
    } finally {
      setVoteBusy(false)
    }
  }

  function handleSelectSentiment(next: Sentiment) {
    setSentiment(next)
    setRating(next === 'positive' ? 5 : next === 'neutral' ? 3 : 1)
  }

  function handleSelectRating(next: number) {
    setRating(next)
    if (next >= 4) setSentiment('positive')
    else if (next === 3) setSentiment('neutral')
    else setSentiment('negative')
  }

  function handleAppendTag(tag: string) {
    if (commentText.includes(tag)) return
    const trimmed = commentText.trimEnd()
    const sep = trimmed.length === 0 ? '' : /[，。！？、；,.!?\s]$/.test(trimmed) ? '' : '，'
    const next = `${trimmed}${sep}${tag}`
    if (next.length <= 500) {
      setCommentText(next)
      textareaRef.current?.focus()
    }
  }

  async function submitComment() {
    if (!productId || commentBusy) return
    const text = commentText.trim()
    if (text.length < 2) {
      setFeedbackMsg({ kind: 'err', text: '评价内容至少输入 2 个字' })
      textareaRef.current?.focus()
      return
    }
    setCommentBusy(true)
    setFeedbackMsg(null)
    const cleanAuthor = authorName.trim()
    try {
      const created = await publicApi.createProductComment(productId, {
        author_name: cleanAuthor,
        sentiment,
        rating,
        content: text,
      })
      if (cleanAuthor) saveAuthor(cleanAuthor)
      setCommentText('')
      if (created.status === 'visible') {
        setComments((prev) => [created, ...prev])
        setCommentTotal((prev) => prev + 1)
        setSentimentFilter('all')
        setFeedbackMsg({ kind: 'ok', text: '评价已发布，感谢分享真实使用体验！' })
      } else {
        setFeedbackMsg({ kind: 'ok', text: '评价已提交，审核通过后将公开展示。' })
      }
    } catch (err) {
      setFeedbackMsg({ kind: 'err', text: err instanceof Error ? err.message : '发表评价失败' })
    } finally {
      setCommentBusy(false)
    }
  }

  function onSubmitComment(e: React.FormEvent) {
    e.preventDefault()
    void submitComment()
  }

  async function onLoadMoreComments() {
    if (!productId || loadingMore) return
    setLoadingMore(true)
    try {
      const nextPage = commentPage + 1
      const res = await publicApi.productComments(productId, nextPage, COMMENTS_PAGE_SIZE)
      setComments((prev) => {
        const seen = new Set(prev.map((item) => item.id))
        const appended = res.items.filter((item) => !seen.has(item.id))
        return [...prev, ...appended]
      })
      setCommentTotal(res.total)
      setCommentPage(nextPage)
    } catch (err) {
      setFeedbackMsg({ kind: 'err', text: err instanceof Error ? err.message : '加载更多评价失败' })
    } finally {
      setLoadingMore(false)
    }
  }

  if (error) {
    return (
      <section className="panel">
        <h2>商品暂不可访问</h2>
        <p className="muted">{error}</p>
        <Link to="/" className="btn">
          返回商品目录
        </Link>
      </section>
    )
  }

  if (!data) {
    return <section className="panel muted">正在加载商品与历史追踪数据…</section>
  }

  const { product, shop, history } = data
  const totalVotes = likeCount + dislikeCount
  const likeRate = totalVotes > 0 ? Math.round((likeCount / totalVotes) * 100) : null
  const isLongDesc =
    Boolean(product.description) &&
    (product.description.length > 240 || product.description.split('\n').length > 5)

  const reversedHistory = [...history].reverse()
  const visibleHistory = historyExpanded
    ? reversedHistory
    : reversedHistory.slice(0, HISTORY_COLLAPSE_LIMIT)
  const hiddenHistoryCount = Math.max(0, reversedHistory.length - HISTORY_COLLAPSE_LIMIT)

  const displayRating = hoverRating || rating
  const ratingInfo = RATING_TEXT[displayRating] ?? RATING_TEXT[5]
  const canSubmit = !commentBusy && commentText.trim().length >= 2
  const hasMoreComments = comments.length < commentTotal

  return (
    <>
      <div className="breadcrumb">
        <Link to="/">首页</Link>
        <span>/</span>
        <Link to={`/categories/${encodeURIComponent(product.category_code)}`}>{product.category_name}</Link>
        <span>/</span>
        <b>{product.name}</b>
      </div>

      <section className="pd-hero">
        <div className="pd-hero-main">
          <div className="pd-hero-info">
            <div className="pd-badges">
              <span className="pill sky">{product.category_name}</span>
              {product.stock_status === 'available' ? (
                <span className="pill green pd-stock-pill">
                  有货{product.stock_count !== null ? `（库存 ${product.stock_count}）` : ''}
                </span>
              ) : product.stock_status === 'out_of_stock' ? (
                <span className="pill amber pd-stock-pill">暂时缺货</span>
              ) : (
                <span className="pill muted pd-stock-pill">库存待确认</span>
              )}
              {product.attr_tags.map((t) => (
                <span key={t} className="pill muted">
                  {t}
                </span>
              ))}
            </div>

            <h1 className="pd-title">{product.name}</h1>

            <div className="pd-meta">
              <span className="pd-meta-item">
                <LineIcon d="M4 13v8h16v-8 M3 8l2-5h14l2 5v1a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z" />
                供应小店：
                <Link to={`/shops/${encodeURIComponent(shop.id)}`} className="pd-shop-link">
                  {shop.name}
                </Link>
              </span>
              <span className="pd-meta-item" title={`精确同步时间：${formatTime(product.last_synced_at)}`}>
                <LineIcon d="M12 6v6l4 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z" />
                最近同步：<span className="mono">{formatTime(product.last_synced_at)}</span>
              </span>
            </div>
          </div>

          <div className="pd-price-box">
            <div className="pd-price-current mono">
              {formatPrice(product.price, product.currency)}
            </div>
            {product.market_price ? (
              <div className="pd-price-market mono">
                原价 {formatPrice(product.market_price, product.currency)}
              </div>
            ) : null}
            {product.product_url && (
              <a
                href={product.product_url}
                target="_blank"
                rel="noopener noreferrer nofollow ugc"
                className="btn primary pd-cta-btn"
                onClick={() => {
                  if (productId) {
                    void publicApi.recordProductEvent(productId, 'outbound_click').catch(() => undefined)
                  }
                }}
              >
                前往原店铺查看 / 下单
                <LineIcon d="M7 17 17 7 M9 7h8v8" />
              </a>
            )}
            <FavoriteButton
              targetType="product"
              targetId={product.id}
              size="md"
              className="pd-cta-btn"
            />
          </div>
        </div>

        <div className="pd-engagement">
          <div className="pd-vote-group">
            <button
              type="button"
              className={`pd-vote-btn is-like${userVote === 'like' ? ' active' : ''}`}
              aria-pressed={userVote === 'like'}
              disabled={voteBusy}
              onClick={() => void onVote('like')}
            >
              <ThumbUpIcon filled={userVote === 'like'} />
              <span>靠谱推荐</span>
              <span className="pd-vote-count mono">{likeCount}</span>
            </button>
            <button
              type="button"
              className={`pd-vote-btn is-dislike${userVote === 'dislike' ? ' active' : ''}`}
              aria-pressed={userVote === 'dislike'}
              disabled={voteBusy}
              onClick={() => void onVote('dislike')}
            >
              <ThumbDownIcon filled={userVote === 'dislike'} />
              <span>避坑 / 踩</span>
              <span className="pd-vote-count mono">{dislikeCount}</span>
            </button>
            {likeRate !== null && (
              <div className="pd-ratio" title={`共 ${totalVotes} 人表态，${likeCount} 人推荐`}>
                <div className="pd-ratio-bar" aria-hidden="true">
                  <div className="pd-ratio-fill" style={{ width: `${likeRate}%` }} />
                </div>
                <span className="mono">{likeRate}% 推荐</span>
              </div>
            )}
          </div>

          <div className="pd-engagement-right">
            <span className="pd-sort-hint">真实反馈将用于持续优化商品排序</span>
            <button type="button" className="pd-jump-btn" onClick={jumpToReviews}>
              <LineIcon d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              <span>
                {commentTotal > 0 ? `查看 ${commentTotal} 条体验反馈` : '写下第一条体验反馈'}
              </span>
              <LineIcon d="m6 9 6 6 6-6" />
            </button>
          </div>
        </div>

        {voteError && (
          <div className="pd-alert is-err is-inline" role="alert">
            <span className="pd-alert-content">
              <LineIcon d="M12 9v4 M12 17h.01 M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              {voteError}
            </span>
            <button
              type="button"
              className="pd-alert-close"
              aria-label="关闭提示"
              onClick={() => setVoteError('')}
            >
              ×
            </button>
          </div>
        )}

        {product.description && (
          <div className="pd-desc">
            <div className="pd-desc-head">
              <span className="pd-desc-title">
                <LineIcon d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8" />
                商品说明与购买须知
              </span>
              {isLongDesc && (
                <button
                  type="button"
                  className="pd-desc-toggle"
                  onClick={() => setDescExpanded((v) => !v)}
                >
                  {descExpanded ? '收起说明' : '展开全部'}
                </button>
              )}
            </div>
            <div className={`pd-desc-body${isLongDesc && !descExpanded ? ' is-clamped' : ''}`}>
              {product.description}
            </div>
          </div>
        )}
      </section>

      <ProductPriceChart history={history} currency={product.currency} />

      <section className="pd-panel">
        <div className="pd-panel-head">
          <div className="pd-panel-title">
            <h2>价格与库存变化记录</h2>
            <span className="pd-count-badge">最近 90 天</span>
          </div>
          {history.length > 0 && (
            <span className="muted mono" style={{ fontSize: 12 }}>
              共 {history.length} 条观测记录
            </span>
          )}
        </div>

        <div className="table-wrap">
          <table className="pd-history-table">
            <thead>
              <tr>
                <th>观测时间</th>
                <th>变动事件</th>
                <th>价格变化</th>
                <th>幅度</th>
                <th>库存变化</th>
                <th>在售状态</th>
              </tr>
            </thead>
            <tbody>
              {visibleHistory.map((h) => {
                const meta =
                  h.change_type === 'status_change' && h.new_availability === 'missing'
                    ? { label: '已下架', cls: 'muted' }
                    : h.change_type === 'status_change' &&
                        h.old_availability === 'missing' &&
                        h.new_availability === 'active'
                      ? { label: '重新上架', cls: 'sky' }
                      : (CHANGE_TEXT[h.change_type] ?? { label: h.change_type, cls: 'muted' })
                const priceChanged =
                  h.old_price !== null &&
                  h.new_price !== null &&
                  Math.abs(h.new_price - h.old_price) >= 0.0001
                const showPct = priceChanged && h.price_delta_pct !== null && h.price_delta_pct !== 0
                const stockChanged = h.old_stock !== null && h.old_stock !== h.new_stock
                const isMissing = h.new_availability === 'missing'
                return (
                  <tr key={h.id}>
                    <td className="mono muted" style={{ fontSize: 12.5 }}>
                      <span>{formatTime(h.observed_at)}</span>
                    </td>
                    <td>
                      <span className={`pill ${meta.cls}`}>{meta.label}</span>
                    </td>
                    <td className="mono">
                      <span className="pd-card-k">价格变化</span>
                      {priceChanged && (
                        <>
                          <span className="pd-history-old">
                            {formatPrice(h.old_price, product.currency)}
                          </span>
                          <span className="pd-history-arrow">→</span>
                        </>
                      )}
                      <span className="pd-history-new">
                        {formatPrice(h.new_price, product.currency)}
                      </span>
                    </td>
                    <td className="mono">
                      <span className="pd-card-k">变动幅度</span>
                      {showPct ? (
                        <span className={`pill ${(h.price_delta_pct ?? 0) < 0 ? 'green' : 'red'}`}>
                          {(h.price_delta_pct ?? 0) > 0 ? '+' : ''}
                          {h.price_delta_pct}%
                        </span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td className="mono">
                      <span className="pd-card-k">库存变化</span>
                      {stockChanged ? (
                        <>
                          <span className="muted">{h.old_stock}</span>
                          <span className="pd-history-arrow">→</span>
                        </>
                      ) : null}
                      <span>{h.new_stock !== null ? h.new_stock : '未知'}</span>
                    </td>
                    <td>
                      <span className="pd-card-k">在售状态</span>
                      <span className={`pd-status-text${isMissing ? ' is-missing' : ''}`}>
                        {isMissing ? '已下架' : '在售'}
                      </span>
                    </td>
                  </tr>
                )
              })}
              {history.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 28 }} className="muted">
                    尚无历史变更记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {hiddenHistoryCount > 0 && (
          <div className="pd-expand-bar">
            <button
              type="button"
              className="pd-link-btn"
              onClick={() => setHistoryExpanded((v) => !v)}
            >
              {historyExpanded
                ? '收起部分历史记录'
                : `展开全部 ${reversedHistory.length} 条记录（还有 ${hiddenHistoryCount} 条）`}
            </button>
          </div>
        )}
      </section>

      <section
        id="reviews-section"
        ref={reviewsRef}
        className={`pd-panel pd-reviews-panel${reviewsHighlighted ? ' is-highlighted' : ''}`}
      >
        <div className="pd-panel-head">
          <div className="pd-panel-title">
            <h2>真实体验评价与避坑反馈</h2>
            <span className="pd-count-badge mono">{commentTotal}</span>
            {avgRating && (
              <span className="pd-avg-badge mono" title={`基于已展示的 ${comments.length} 条评价计算`}>
                <StarIcon />
                {avgRating} 分
              </span>
            )}
          </div>

          {comments.length > 0 && (
            <div className="pd-filter-tabs" role="tablist" aria-label="按态度筛选评价">
              {(
                [
                  { key: 'all', label: '全部', count: comments.length },
                  { key: 'positive', label: '推荐', count: sentimentCounts.positive },
                  { key: 'neutral', label: '一般', count: sentimentCounts.neutral },
                  { key: 'negative', label: '避坑', count: sentimentCounts.negative },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={sentimentFilter === tab.key}
                  className={`pd-filter-tab${sentimentFilter === tab.key ? ' active' : ''}`}
                  onClick={() => setSentimentFilter(tab.key)}
                >
                  {tab.label}
                  <small className="mono">{tab.count}</small>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pd-reviews-body">
          {feedbackMsg && (
            <div className={`pd-alert ${feedbackMsg.kind === 'err' ? 'is-err' : 'is-ok'}`} role="status">
              <span className="pd-alert-content">
                {feedbackMsg.kind === 'ok' ? (
                  <LineIcon d="M22 11.08V12a10 10 0 1 1-5.93-9.14 M22 4 12 14.01l-3-3" />
                ) : (
                  <LineIcon d="M12 9v4 M12 17h.01 M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                )}
                {feedbackMsg.text}
              </span>
              <button
                type="button"
                className="pd-alert-close"
                aria-label="关闭提示"
                onClick={() => setFeedbackMsg(null)}
              >
                ×
              </button>
            </div>
          )}

          <form className="pd-composer" onSubmit={onSubmitComment}>
            <div className="pd-composer-top">
              <div className="pd-sentiment-group" role="radiogroup" aria-label="选择体验态度">
                <button
                  type="button"
                  role="radio"
                  aria-checked={sentiment === 'positive'}
                  className={`pd-sentiment-opt is-positive${sentiment === 'positive' ? ' active' : ''}`}
                  onClick={() => handleSelectSentiment('positive')}
                >
                  <ThumbUpIcon filled={sentiment === 'positive'} />
                  <span>靠谱推荐</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={sentiment === 'neutral'}
                  className={`pd-sentiment-opt is-neutral${sentiment === 'neutral' ? ' active' : ''}`}
                  onClick={() => handleSelectSentiment('neutral')}
                >
                  <LineIcon d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M8 12h8" />
                  <span>一般体验</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={sentiment === 'negative'}
                  className={`pd-sentiment-opt is-negative${sentiment === 'negative' ? ' active' : ''}`}
                  onClick={() => handleSelectSentiment('negative')}
                >
                  <LineIcon d="M12 9v4 M12 17h.01 M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <span>避坑吐槽</span>
                </button>
              </div>

              <div
                className="pd-star-picker"
                onMouseLeave={() => setHoverRating(0)}
                aria-label="选择星级评分"
              >
                <div className="pd-star-row" role="radiogroup" aria-label="星级评分">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const lit = star <= displayRating
                    return (
                      <button
                        key={star}
                        type="button"
                        role="radio"
                        aria-checked={rating === star}
                        aria-label={`${star} 星`}
                        className={`pd-star-btn${lit ? ' is-lit' : ''}`}
                        onMouseEnter={() => setHoverRating(star)}
                        onFocus={() => setHoverRating(star)}
                        onBlur={() => setHoverRating(0)}
                        onClick={() => handleSelectRating(star)}
                      >
                        <StarIcon />
                      </button>
                    )
                  })}
                </div>
                <span className={`pd-rating-label tone-${ratingInfo.tone}`}>
                  {ratingInfo.label}
                </span>
              </div>
            </div>

            <textarea
              ref={textareaRef}
              className="pd-textarea"
              rows={3}
              maxLength={500}
              placeholder="分享发货速度、账号稳定性、质保兑现情况或避坑提醒，帮助更多买家决策…"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && canSubmit) {
                  e.preventDefault()
                  void submitComment()
                }
              }}
            />

            <div className="pd-quick-tags">
              <span className="pd-quick-label">快捷标签</span>
              <div className="pd-quick-chips">
                {QUICK_TAGS[sentiment].map((tag) => {
                  const added = commentText.includes(tag)
                  return (
                    <button
                      key={tag}
                      type="button"
                      className={`pd-quick-chip${added ? ' is-added' : ''}`}
                      onClick={() => handleAppendTag(tag)}
                    >
                      <span className="pd-quick-chip-sign" aria-hidden="true">
                        {added ? '✓' : '+'}
                      </span>
                      {tag}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="pd-composer-foot">
              <div className="pd-nickname-wrap">
                <LineIcon d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" />
                <input
                  type="text"
                  className="pd-nickname-input"
                  placeholder="昵称（选填，默认匿名访客）"
                  maxLength={40}
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                />
              </div>

              <div className="pd-submit-side">
                <span className={`pd-char-count mono${commentText.length >= 450 ? ' is-near' : ''}`}>
                  {commentText.length} / 500
                </span>
                <span className="pd-kbd-hint mono" aria-hidden="true">
                  ⌘/Ctrl + Enter
                </span>
                <button
                  type="submit"
                  className="btn primary pd-submit-btn"
                  disabled={!canSubmit}
                  title={commentText.trim().length < 2 ? '请至少输入 2 个字的真实体验' : '发布反馈'}
                >
                  {commentBusy ? (
                    <>
                      <LineIcon className="pd-spin" d="M21 12a9 9 0 1 1-6.219-8.56" />
                      提交中…
                    </>
                  ) : (
                    <>
                      <LineIcon d="M22 2 11 13 M22 2l-7 20-4-9-9-4 20-7z" />
                      发布反馈
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          <div className="pd-comment-list">
            {filteredComments.map((c) => {
              const sm = SENTIMENT_META[c.sentiment] ?? { label: c.sentiment, cls: 'muted' }
              const clampedRating = Math.max(1, Math.min(5, c.rating))
              const isAnon = !c.author_name || c.author_name === '匿名访客'
              const initial = isAnon ? '' : (Array.from(c.author_name.trim())[0] || '').toUpperCase()
              return (
                <article key={c.id} className="pd-comment-card">
                  <div className={`pd-avatar tone-${c.sentiment}`} aria-hidden="true">
                    {isAnon ? (
                      <LineIcon d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" />
                    ) : (
                      initial
                    )}
                  </div>
                  <div className="pd-comment-main">
                    <div className="pd-comment-head">
                      <div className="pd-comment-author-row">
                        <strong className="pd-comment-author">{c.author_name || '匿名访客'}</strong>
                        <span className={`pill ${sm.cls}`}>{sm.label}</span>
                        <span
                          className="pd-stars-display"
                          aria-label={`评分 ${clampedRating} 星（满分 5 星）`}
                          title={`${clampedRating} / 5 星`}
                        >
                          {[1, 2, 3, 4, 5].map((i) => (
                            <StarIcon
                              key={i}
                              className={i <= clampedRating ? 'is-filled' : 'is-empty'}
                            />
                          ))}
                        </span>
                      </div>
                      <time
                        className="pd-comment-time mono"
                        dateTime={c.created_at}
                        title={formatTime(c.created_at)}
                      >
                        {formatRelativeTime(c.created_at)}
                      </time>
                    </div>
                    <div className="pd-comment-content">{c.content}</div>
                  </div>
                </article>
              )
            })}

            {filteredComments.length === 0 && (
              <div className="pd-empty">
                <div className="pd-empty-icon" aria-hidden="true">
                  <LineIcon d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </div>
                <strong>
                  {comments.length === 0 ? '暂无买家反馈' : '该分类下暂无对应评价'}
                </strong>
                <p>
                  {comments.length === 0
                    ? '欢迎在上方分享你的真实使用体验或避坑提醒，帮助更多人做出判断。'
                    : '可以切换上方筛选标签查看全部买家反馈。'}
                </p>
              </div>
            )}
          </div>

          {hasMoreComments && (
            <div className="pd-load-more">
              <button
                type="button"
                className="pd-link-btn"
                disabled={loadingMore}
                onClick={() => void onLoadMoreComments()}
              >
                {loadingMore
                  ? '正在加载更多评价…'
                  : `加载更多评价（已展示 ${comments.length} / ${commentTotal}）`}
              </button>
            </div>
          )}
        </div>
      </section>
    </>
  )
}
