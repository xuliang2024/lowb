import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { PublicCatalogResp } from '../api'

const platformPaths: Record<string, string> = {
  all: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  grok: 'M3 21 21 3M12 20a8 8 0 0 0 7.8-10M12 4a8 8 0 0 0-7.8 10M6 18l7-4 5-8',
  ai_tools: 'M7 8l-4 4 4 4M17 8l4 4-4 4M14 4l-4 16',
  api: 'M3 4h18v6H3z M3 14h18v6H3z M7 7h1 M7 17h1',
  email: 'M3 5h18v14H3z M3 7l9 6 9-6',
  sms: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z M8 9h8M8 13h5',
  other: 'M5 12h.01M12 12h.01M19 12h.01',
}

export function PlatformIcon({ id }: { id: string }) {
  return (
    <span className="platform-icon" data-platform={id} aria-hidden="true">
      <svg className="line-icon" width="20" height="20" viewBox="0 0 24 24">
        {id === 'chatgpt' ? (
          [0, 60, 120, 180, 240, 300].map((angle) => (
            <path key={angle} transform={`rotate(${angle} 12 12)`} strokeWidth="1.65"
              d="M9 13.73V6.65l5.21-3.01a5.34 5.34 0 0 1 8 4.63 5.28 5.28 0 0 1-.8 2.8" />
          ))
        ) : id === 'claude' ? (
          [0, 22, 46, 68, 92, 116, 139, 160].map((angle) => (
            <path key={angle} transform={`rotate(${angle} 12 12)`} d="M12 2v20" strokeWidth="2.4" />
          ))
        ) : id === 'gemini' ? (
          <path d="M12 0Q13.4 10.6 24 12 13.4 13.4 12 24 10.6 13.4 0 12 10.6 10.6 12 0" fill="currentColor" stroke="none" />
        ) : (
          <path d={platformPaths[id] ?? platformPaths.other} strokeWidth={id === 'other' ? 3.8 : 1.9} />
        )}
      </svg>
    </span>
  )
}

export function PlatformNav({ catalog, active, viewParam = '', onSelect }: {
  catalog: PublicCatalogResp | null
  active: string
  viewParam?: string
  onSelect: (key: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const list = useRef<HTMLDivElement>(null)

  // 直接打开平台链接、收起列表时也让当前选项处在可视区内。
  useEffect(() => {
    const bar = list.current
    const selected = bar?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!bar || !selected || expanded) return
    const observer = new ResizeObserver(() => {
      if (bar.scrollWidth > bar.clientWidth) {
        bar.scrollLeft = selected.offsetLeft - (bar.clientWidth - selected.offsetWidth) / 2
      }
    })
    observer.observe(bar)
    return () => observer.disconnect()
  }, [active, expanded, catalog])

  const options = [
    { key: '', short_name: '全部', category_count: catalog?.total_categories, description: '全部平台' },
    ...(catalog?.platforms ?? []),
  ]

  function buildHref(key: string): string {
    const base = key ? `/platforms/${encodeURIComponent(key)}` : '/'
    return viewParam ? `${base}?view=${encodeURIComponent(viewParam)}` : base
  }

  return (
    <nav className="platform-nav" aria-label="平台分类">
      <h2>平台分类</h2>
      <div className={`platform-bar${expanded ? ' expanded' : ''}`} id="platforms" ref={list}>
        {options.map((p) => (
          <Link
            key={p.key || 'all'}
            to={buildHref(p.key)}
            className="platform-tab"
            aria-current={active === p.key ? 'page' : undefined}
            onClick={() => {
              setExpanded(false)
              onSelect(p.key)
            }}
            title={p.description}
          >
            <PlatformIcon id={p.key || 'all'} />
            <span>{p.short_name}</span>
            <span className="platform-count mono">{p.category_count}</span>
          </Link>
        ))}
      </div>
      {options.length > 1 && (
        <button
          className="expand-platforms"
          type="button"
          aria-label={expanded ? '收起平台分类' : '展开平台分类'}
          aria-controls="platforms"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <svg className="line-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      )}
    </nav>
  )
}
