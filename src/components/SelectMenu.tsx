import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import './select-menu.css'

export interface SelectOption {
  value: string
  label: string
}

export interface SelectMenuProps {
  id?: string
  ariaLabel?: string
  value: string
  options: readonly SelectOption[]
  onChange: (value: string) => void
  icon?: 'sort' | 'filter' | 'none'
  align?: 'left' | 'right'
  size?: 'sm' | 'md' | 'lg'
  fullWidth?: boolean
  minMenuWidth?: number
  className?: string
}

interface MenuPosition {
  top: number
  left: number
  minWidth: number
  above: boolean
}

const VIEWPORT_PADDING = 8
const MENU_OFFSET = 6

export function SelectMenu({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  icon = 'none',
  align = 'left',
  size = 'md',
  fullWidth = false,
  minMenuWidth,
  className,
}: SelectMenuProps) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [position, setPosition] = useState<MenuPosition | null>(null)

  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const listboxId = useId()

  const selectedIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value),
  )
  const selectedOption = options[selectedIndex] ?? options[0]

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return

    const rect = trigger.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight

    // 如果触发按钮完全滚出视口，自动收起弹层
    if (rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw) {
      setOpen(false)
      return
    }

    const baseMinWidth = Math.max(rect.width, minMenuWidth ?? 168)
    const maxAllowedWidth = Math.max(120, vw - VIEWPORT_PADDING * 2)
    const minWidth = Math.min(baseMinWidth, maxAllowedWidth)

    const menuEl = menuRef.current
    const measuredWidth = menuEl ? Math.max(menuEl.offsetWidth, minWidth) : minWidth
    const estimatedHeight = Math.min(options.length * 38 + 12, 320)
    const measuredHeight = menuEl ? menuEl.offsetHeight : estimatedHeight

    const spaceBelow = vh - rect.bottom - VIEWPORT_PADDING
    const spaceAbove = rect.top - VIEWPORT_PADDING
    const above = spaceBelow < measuredHeight + MENU_OFFSET && spaceAbove > spaceBelow

    const top = above
      ? Math.max(VIEWPORT_PADDING, rect.top - measuredHeight - MENU_OFFSET)
      : Math.min(vh - VIEWPORT_PADDING - measuredHeight, rect.bottom + MENU_OFFSET)

    let left = align === 'right' ? rect.right - measuredWidth : rect.left
    if (left + measuredWidth > vw - VIEWPORT_PADDING) {
      left = vw - VIEWPORT_PADDING - measuredWidth
    }
    if (left < VIEWPORT_PADDING) {
      left = VIEWPORT_PADDING
    }

    setPosition({
      top: Math.round(top),
      left: Math.round(left),
      minWidth: Math.round(minWidth),
      above,
    })
  }, [align, minMenuWidth, options.length])

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) {
      triggerRef.current?.focus()
    }
  }, [])

  const openMenu = useCallback(() => {
    setActiveIndex(selectedIndex)
    setOpen(true)
  }, [selectedIndex])

  useLayoutEffect(() => {
    if (!open) return
    updatePosition()
  }, [open, updatePosition])

  useEffect(() => {
    if (!open) return

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return
      }
      setOpen(false)
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeMenu(true)
      }
    }

    const onViewportChange = () => updatePosition()

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', onViewportChange)
    window.addEventListener('scroll', onViewportChange, true)

    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('scroll', onViewportChange, true)
    }
  }, [open, closeMenu, updatePosition])

  useEffect(() => {
    if (!open || activeIndex < 0) return
    optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex])

  const handleSelect = (nextValue: string) => {
    closeMenu(false)
    if (nextValue !== value) {
      onChange(nextValue)
    }
  }

  const handleTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (options.length === 0) return

    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        openMenu()
      }
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (prev + 1) % options.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => (prev - 1 + options.length) % options.length)
    } else if (e.key === 'Home') {
      e.preventDefault()
      setActiveIndex(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      setActiveIndex(options.length - 1)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const target = options[activeIndex] ?? selectedOption
      if (target) handleSelect(target.value)
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  const rootClass = [
    'select-menu',
    `size-${size}`,
    fullWidth ? 'is-full' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ')

  const menuStyle: CSSProperties | undefined = position
    ? {
        top: position.top,
        left: position.left,
        minWidth: position.minWidth,
      }
    : { visibility: 'hidden', top: 0, left: 0 }

  return (
    <div className={rootClass}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className={`select-menu-trigger${open ? ' is-open' : ''}`}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={
          open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
        }
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="select-menu-value">
          {icon === 'sort' && (
            <svg
              className="line-icon select-menu-prefix"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M3 7h10M3 12h7M3 17h4M17 6v12m-3-3 3 3 3-3" />
            </svg>
          )}
          {icon === 'filter' && (
            <svg
              className="line-icon select-menu-prefix"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M4 6h16l-6 7v5l-4 2v-7z" />
            </svg>
          )}
          <span className="select-menu-label">{selectedOption?.label ?? ''}</span>
        </span>
        <svg
          className="line-icon select-menu-chevron"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            className={`select-menu-popover${position?.above ? ' is-above' : ''}`}
            style={menuStyle}
          >
            {options.map((opt, idx) => {
              const selected = opt.value === value
              const active = idx === activeIndex
              return (
                <button
                  key={opt.value}
                  ref={(el) => {
                    optionRefs.current[idx] = el
                  }}
                  id={`${listboxId}-opt-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  tabIndex={-1}
                  className={`select-menu-option${selected ? ' is-selected' : ''}${
                    active ? ' is-active' : ''
                  }`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelect(opt.value)}
                >
                  <span className="select-menu-option-label">{opt.label}</span>
                  {selected && (
                    <svg
                      className="line-icon select-menu-check"
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path d="m5 12.5 4.5 4.5L19 7.5" />
                    </svg>
                  )}
                </button>
              )
            })}
          </div>,
          document.body,
        )}
    </div>
  )
}
