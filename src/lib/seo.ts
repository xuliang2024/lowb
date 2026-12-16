import { useEffect } from 'react'

export const SITE_NAME = 'Lowb.cc 行情'
export const SITE_ORIGIN = 'https://lowb.cc'
export const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/og-image.png`
export const DEFAULT_DESC =
  '聚合公开渠道的自助小店商品实时报价、ChatGPT/Claude/Gemini 账号行情比价、API 中转站可用率监控、货源供应商黄页与 90 天价格库存历史追踪。'

export interface PageSeoConfig {
  title: string
  description?: string
  canonicalPath?: string
  robots?: string
  ogType?: 'website' | 'product' | 'article'
  ogImage?: string
  jsonLd?: Record<string, unknown> | Record<string, unknown>[]
}

export function buildCanonicalUrl(path = '/'): string {
  if (/^https?:\/\//i.test(path)) return path
  const clean = path.startsWith('/') ? path : `/${path}`
  return `${SITE_ORIGIN}${clean}`
}

export function buildBreadcrumbJsonLd(items: { name: string; path: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: buildCanonicalUrl(item.path),
    })),
  }
}

export function buildFaqJsonLd(faqs: { q: string; a: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  }
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function upsertLink(rel: string, href: string, extra?: Record<string, string>): void {
  const selector = extra?.type
    ? `link[rel="${rel}"][type="${extra.type}"]`
    : `link[rel="${rel}"]`
  let el = document.head.querySelector<HTMLLinkElement>(selector)
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', rel)
    if (extra) {
      for (const [k, v] of Object.entries(extra)) el.setAttribute(k, v)
    }
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

function syncJsonLd(data?: Record<string, unknown> | Record<string, unknown>[]): void {
  const existing = document.head.querySelectorAll('script[data-lowb-seo-ld="1"]')
  existing.forEach((node) => node.remove())
  if (!data) return
  const list = Array.isArray(data) ? data : [data]
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.setAttribute('data-lowb-seo-ld', '1')
    script.textContent = JSON.stringify(item)
    document.head.appendChild(script)
  }
}

export function usePageSeo(config: PageSeoConfig): void {
  const title = config.title
  const description = (config.description || DEFAULT_DESC).replace(/\s+/g, ' ').trim().slice(0, 180)
  const canonical = buildCanonicalUrl(config.canonicalPath || '/')
  const robots = config.robots || 'index, follow'
  const ogType = config.ogType || 'website'
  const ogImage = config.ogImage || DEFAULT_OG_IMAGE
  const ldKey = config.jsonLd ? JSON.stringify(config.jsonLd) : ''

  useEffect(() => {
    document.title = title
    upsertMeta('name', 'description', description)
    upsertMeta('name', 'robots', robots)
    upsertLink('canonical', canonical)
    upsertLink('alternate', canonical, { type: 'text/markdown', title: 'Markdown' })

    upsertMeta('property', 'og:type', ogType)
    upsertMeta('property', 'og:site_name', SITE_NAME)
    upsertMeta('property', 'og:locale', 'zh_CN')
    upsertMeta('property', 'og:title', title)
    upsertMeta('property', 'og:description', description)
    upsertMeta('property', 'og:url', canonical)
    upsertMeta('property', 'og:image', ogImage)

    upsertMeta('name', 'twitter:card', 'summary_large_image')
    upsertMeta('name', 'twitter:title', title)
    upsertMeta('name', 'twitter:description', description)
    upsertMeta('name', 'twitter:image', ogImage)

    const parsedLd = ldKey ? (JSON.parse(ldKey) as Record<string, unknown> | Record<string, unknown>[]) : undefined
    syncJsonLd(parsedLd)
  }, [title, description, canonical, robots, ogType, ogImage, ldKey])
}
