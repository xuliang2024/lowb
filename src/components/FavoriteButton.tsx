import { useEffect, useState } from 'react'
import type { FavoriteTargetType } from '../api'
import { useAuth } from '../auth'
import './auth.css'

export function FavoriteButton({
  targetType,
  targetId,
  size = 'md',
  showLabel = true,
  className = '',
}: {
  targetType: FavoriteTargetType
  targetId: string
  size?: 'sm' | 'md'
  showLabel?: boolean
  className?: string
}) {
  const { user, isFavorited, ensureFavoritesChecked, toggleFavorite } = useAuth()
  const [busy, setBusy] = useState(false)
  const [errTip, setErrTip] = useState('')

  useEffect(() => {
    if (user && targetId) {
      ensureFavoritesChecked([{ target_type: targetType, target_id: targetId }])
    }
  }, [user, targetType, targetId, ensureFavoritesChecked])

  const active = isFavorited(targetType, targetId)

  async function onClick(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (busy || !targetId) return
    setBusy(true)
    setErrTip('')
    try {
      await toggleFavorite(targetType, targetId)
    } catch (err) {
      setErrTip(err instanceof Error ? err.message : '操作失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      className={`fav-btn size-${size}${active ? ' is-active' : ''}${showLabel ? '' : ' icon-only'}${className ? ` ${className}` : ''}`}
      aria-pressed={active}
      aria-label={active ? '取消收藏' : '加入收藏'}
      title={errTip || (active ? '点击取消收藏' : '收藏到我的列表')}
      disabled={busy}
      onClick={(e) => void onClick(e)}
    >
      <svg
        width={size === 'sm' ? 15 : 16}
        height={size === 'sm' ? 15 : 16}
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill={active ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 2.5 14.9 8.4l6.5.9-4.7 4.6 1.1 6.5L12 17.3 6.2 20.4l1.1-6.5-4.7-4.6 6.5-.9L12 2.5Z" />
      </svg>
      {showLabel && <span>{active ? '已收藏' : '收藏'}</span>}
    </button>
  )
}
