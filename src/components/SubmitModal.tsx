import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { publicApi } from '../api'
import type { PublicSubmissionResp } from '../api'
import './submit-modal.css'

export type PresetEntityType = 'shop' | 'relay' | 'supplier'

interface SubmitModalContextValue {
  openSubmitModal: (preset?: PresetEntityType) => void
}

const SubmitModalContext = createContext<SubmitModalContextValue>({
  openSubmitModal: () => undefined,
})

export function useSubmitModal(): SubmitModalContextValue {
  return useContext(SubmitModalContext)
}

const TYPE_OPTIONS: {
  key: PresetEntityType
  label: string
  hint: string
  urlLabel: string
  urlPlaceholder: string
  namePlaceholder: string
  busyText: string
  icon: string
}[] = [
  {
    key: 'shop',
    label: '自助小店',
    hint: '链动小铺 / 独立发卡站',
    urlLabel: '小店网址',
    urlPlaceholder: 'https://wzyp.cn/shop/xxxx 或独立发卡网地址',
    namePlaceholder: '选填，留空将自动抓取店铺名称',
    busyText: '正在验证店铺并同步商品…',
    icon: 'M4 13v8h16v-8 M3 8l2-5h14l2 5v1a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z M9 21v-5h6v5',
  },
  {
    key: 'relay',
    label: 'API 中转站',
    hint: 'One-API / 公益站 / 聚合站',
    urlLabel: '中转站网址',
    urlPlaceholder: 'https://api.example.com',
    namePlaceholder: '选填，留空将自动探测站点名称',
    busyText: '正在探测中转站可用性…',
    icon: 'M3 4h18v6H3z M3 14h18v6H3z M7 7h1 M7 17h1',
  },
  {
    key: 'supplier',
    label: '货源供应商',
    hint: 'TG 频道 / 发卡 Bot / 供货站',
    urlLabel: '频道 / Bot 或供货站地址',
    urlPlaceholder: 'https://t.me/channel、@xxxbot 或独立供货站网址',
    namePlaceholder: '选填，例如：XX 批发补货频道',
    busyText: '正在校验并提交审核队列…',
    icon: 'm12 2 9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10',
  },
]

const TYPE_NAME_MAP: Record<PresetEntityType, string> = {
  shop: '自助小店',
  relay: 'API 中转站',
  supplier: '货源供应商',
}

interface AutoDetectResult {
  forcedType?: PresetEntityType
  softType?: PresetEntityType
  badge?: string
}

function detectInputTarget(raw: string): AutoDetectResult {
  const text = raw.trim()
  if (!text) return {}

  if (/^(?:https?:\/\/)?(?:www\.)?(?:wzyp\.cn|pay\.ldxp\.cn|ldxp\.cn|paylxdp\.my\.id)\/shop\/[A-Za-z0-9_-]{2,}/i.test(text)) {
    return {
      forcedType: 'shop',
      badge: '已识别：链动小铺 · 提交后立即同步商品并持续采集',
    }
  }

  const tgMatch =
    text.match(/^@([A-Za-z][A-Za-z0-9_]{3,31})$/) ||
    text.match(/^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/([A-Za-z][A-Za-z0-9_]{3,31})(?:\/.*|\?.*)?$/i)
  if (tgMatch) {
    const isBot = tgMatch[1].toLowerCase().endsWith('bot')
    return {
      forcedType: 'supplier',
      badge: isBot
        ? '已识别：Telegram 发卡机器人 · 归入货源供应商'
        : '已识别：Telegram 公开频道 · 归入货源供应商',
    }
  }

  const hostMatch = text.match(/^(?:https?:\/\/)?(?:www\.)?([A-Za-z0-9.-]+\.[A-Za-z]{2,})/i)
  if (hostMatch) {
    const host = hostMatch[1].toLowerCase()
    if (/(?:^|[.-])(api|relay|oneapi|newapi|sub2api|proxy|gateway)(?:[.-]|$)/i.test(host)) {
      return {
        softType: 'relay',
        badge: '检测到 API / 中转站特征域名',
      }
    }
    if (/(?:^|[.-])(shop|store|faka|card|mall|buy)(?:[.-]|$)/i.test(host)) {
      return {
        softType: 'shop',
        badge: '检测到发卡 / 小店特征域名',
      }
    }
  }

  return {}
}

export function SubmitModalProvider({
  children,
  onPublished,
}: {
  children: ReactNode
  onPublished?: () => void
}) {
  const [open, setOpen] = useState(false)
  const [presetType, setPresetType] = useState<PresetEntityType>('shop')

  const openSubmitModal = useCallback((preset?: PresetEntityType) => {
    setPresetType(preset ?? 'shop')
    setOpen(true)
  }, [])

  const closeSubmitModal = useCallback(() => {
    setOpen(false)
  }, [])

  const value = useMemo(() => ({ openSubmitModal }), [openSubmitModal])

  return (
    <SubmitModalContext.Provider value={value}>
      {children}
      {open && (
        <SubmitModalDialog
          initialType={presetType}
          onClose={closeSubmitModal}
          onPublished={onPublished}
        />
      )}
    </SubmitModalContext.Provider>
  )
}

function SubmitModalDialog({
  initialType,
  onClose,
  onPublished,
}: {
  initialType: PresetEntityType
  onClose: () => void
  onPublished?: () => void
}) {
  const navigate = useNavigate()
  const [entityType, setEntityType] = useState<PresetEntityType>(initialType)
  const [manualPicked, setManualPicked] = useState(false)
  const [url, setUrl] = useState('')
  const [name, setName] = useState('')
  const [contactValue, setContactValue] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [result, setResult] = useState<PublicSubmissionResp | null>(null)
  const urlInputRef = useRef<HTMLInputElement | null>(null)

  const detected = useMemo(() => detectInputTarget(url), [url])
  const currentMeta = TYPE_OPTIONS.find((t) => t.key === entityType) ?? TYPE_OPTIONS[0]

  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusTimer = window.setTimeout(() => urlInputRef.current?.focus(), 40)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.clearTimeout(focusTimer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [busy, onClose])

  function handleUrlChange(nextVal: string) {
    setUrl(nextVal)
    setErr('')
    const info = detectInputTarget(nextVal)
    if (info.forcedType) {
      setEntityType(info.forcedType)
    } else if (info.softType && !manualPicked) {
      setEntityType(info.softType)
    }
  }

  function handleSelectType(next: PresetEntityType) {
    setEntityType(next)
    setManualPicked(true)
    setErr('')
  }

  function resetForAnother() {
    setUrl('')
    setName('')
    setContactValue('')
    setNote('')
    setErr('')
    setResult(null)
    setManualPicked(false)
    window.setTimeout(() => urlInputRef.current?.focus(), 40)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmedUrl = url.trim()
    if (!trimmedUrl) {
      setErr('请填写要提交收录的网址或 Telegram 账号')
      urlInputRef.current?.focus()
      return
    }
    setBusy(true)
    setErr('')
    try {
      const resp = await publicApi.submitEntity({
        url: trimmedUrl,
        entity_type: entityType,
        name: name.trim(),
        contact_value: entityType === 'supplier' ? contactValue.trim() : '',
        note: note.trim(),
      })
      setResult(resp)
      if (resp.result_status === 'published') {
        publicApi.invalidateSummaryCache()
        onPublished?.()
      }
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : '提交失败，请稍后重试')
    } finally {
      setBusy(false)
    }
  }

  function goToDetail(path: string) {
    onClose()
    navigate(path)
  }

  return (
    <div
      className="submit-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose()
      }}
    >
      <div
        className="submit-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="submit-modal-title"
      >
        <div className="submit-head">
          <div>
            <h2 id="submit-modal-title">提交收录</h2>
            <p className="submit-sub">
              提交小店、中转站或货源渠道，系统校验通过后自动纳入持续采集监控
            </p>
          </div>
          <button
            type="button"
            className="submit-close"
            aria-label="关闭弹窗"
            disabled={busy}
            onClick={onClose}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M18 6 6 18 M6 6l12 12" />
            </svg>
          </button>
        </div>

        {result ? (
          <div className="submit-body">
            <div className={`submit-result-card is-${result.result_status}`}>
              <div className="submit-result-icon" aria-hidden="true">
                {result.result_status === 'published' ? (
                  <svg width="24" height="24" viewBox="0 0 24 24">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                ) : result.result_status === 'already_exists' ? (
                  <svg width="24" height="24" viewBox="0 0 24 24">
                    <path d="M12 16v-4 M12 8h.01" />
                    <circle cx="12" cy="12" r="9" />
                  </svg>
                ) : (
                  <svg width="24" height="24" viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
                  </svg>
                )}
              </div>
              <div className="submit-result-main">
                <div className="submit-result-title">
                  {result.result_status === 'published'
                    ? '收录成功，已开启持续采集'
                    : result.result_status === 'already_exists'
                      ? '该站点已在收录目录中'
                      : '提交成功，已进入审核采集队列'}
                </div>
                <p className="submit-result-msg">{result.message}</p>

                <div className="submit-result-entity">
                  <div className="submit-result-entity-row">
                    <strong>{result.entity_name}</strong>
                    <span className="pill sky">
                      {TYPE_NAME_MAP[result.entity_type] ?? result.entity_type}
                    </span>
                  </div>
                  <div className="submit-result-url mono">{result.canonical_url}</div>

                  {Object.keys(result.stats || {}).length > 0 && (
                    <div className="submit-result-stats mono">
                      {typeof result.stats.synced_products === 'number' && (
                        <span className="pill green">
                          已同步 {result.stats.synced_products} 件商品
                        </span>
                      )}
                      {typeof result.stats.in_stock_products === 'number' && (
                        <span className="pill">
                          有货 {result.stats.in_stock_products} 件
                        </span>
                      )}
                      {typeof result.stats.http_status === 'number' && result.stats.http_status > 0 && (
                        <span className="pill green">HTTP {result.stats.http_status}</span>
                      )}
                      {typeof result.stats.latency_ms === 'number' && result.stats.latency_ms > 0 && (
                        <span className="pill">延迟 {result.stats.latency_ms}ms</span>
                      )}
                      {result.stats.register_enabled === true && (
                        <span className="pill green">开放注册</span>
                      )}
                      {typeof result.stats.version === 'string' && result.stats.version && (
                        <span className="pill muted">{result.stats.version}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="submit-foot">
              <button type="button" className="btn" onClick={resetForAnother}>
                继续提交其他
              </button>
              {result.detail_path ? (
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => goToDetail(result.detail_path)}
                >
                  立即查看详情 →
                </button>
              ) : (
                <button type="button" className="btn primary" onClick={onClose}>
                  知道了
                </button>
              )}
            </div>
          </div>
        ) : (
          <form className="submit-body" onSubmit={(e) => void handleSubmit(e)}>
            <div className="submit-type-grid" role="radiogroup" aria-label="选择收录类型">
              {TYPE_OPTIONS.map((opt) => {
                const active = opt.key === entityType
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`submit-type-card${active ? ' is-active' : ''}`}
                    disabled={busy}
                    onClick={() => handleSelectType(opt.key)}
                  >
                    <span className="submit-type-icon" aria-hidden="true">
                      <svg width="18" height="18" viewBox="0 0 24 24">
                        <path d={opt.icon} />
                      </svg>
                    </span>
                    <span className="submit-type-label">{opt.label}</span>
                    <span className="submit-type-hint">{opt.hint}</span>
                  </button>
                )
              })}
            </div>

            <div className="submit-field">
              <label htmlFor="submit-url-input">
                {currentMeta.urlLabel} <span className="submit-req">*</span>
              </label>
              <input
                ref={urlInputRef}
                id="submit-url-input"
                type="text"
                required
                disabled={busy}
                autoComplete="off"
                spellCheck={false}
                placeholder={currentMeta.urlPlaceholder}
                value={url}
                onChange={(e) => handleUrlChange(e.target.value)}
              />
              {detected.badge && (
                <div className="submit-detect-badge">
                  <span className="submit-detect-dot" aria-hidden="true" />
                  {detected.badge}
                </div>
              )}
            </div>

            <div className="submit-field-row">
              <div className="submit-field">
                <label htmlFor="submit-name-input">站点 / 渠道名称</label>
                <input
                  id="submit-name-input"
                  type="text"
                  maxLength={120}
                  disabled={busy}
                  placeholder={currentMeta.namePlaceholder}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              {entityType === 'supplier' && (
                <div className="submit-field">
                  <label htmlFor="submit-contact-input">公开联系方式（选填）</label>
                  <input
                    id="submit-contact-input"
                    type="text"
                    maxLength={120}
                    disabled={busy}
                    placeholder="@频道 / Bot 或公开微信号"
                    value={contactValue}
                    onChange={(e) => setContactValue(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="submit-field">
              <label htmlFor="submit-note-input">
                补充说明 <span className="submit-opt">（选填，主营品类或特点）</span>
              </label>
              <textarea
                id="submit-note-input"
                rows={2}
                maxLength={200}
                disabled={busy}
                placeholder="例如：主营 ChatGPT Plus / Claude 成品号，现货自动发货"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            {err && (
              <div className="submit-error" role="alert">
                {err}
              </div>
            )}

            <div className="submit-policy">
              链动小铺与 API 中转站验证通过后将立即上线并定时采集；货源渠道及待识别站点进入审核队列。
            </div>

            <div className="submit-foot">
              <button type="button" className="btn" disabled={busy} onClick={onClose}>
                取消
              </button>
              <button type="submit" className="btn primary submit-confirm-btn" disabled={busy}>
                {busy && <span className="submit-spinner" aria-hidden="true" />}
                {busy ? currentMeta.busyText : '提交并开始采集'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
