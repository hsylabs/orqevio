import { type KeyboardEvent, type PointerEvent, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { readingSign } from '../../lib/direction'
import { localPref, setLocalPref } from '../../lib/theme'

/** How wide the side panel can be on a wide window, in px; a phone's drawer keeps its own width. */
export const SIDEBAR_WIDTH = { min: 220, max: 480, normal: 260 } as const
/** One arrow press: a small step, or a large one with Shift. */
const STEP = 16
const BIG_STEP = 64
const PREF = 'sidebarWidth'

export const clampWidth = (width: number) => Math.min(SIDEBAR_WIDTH.max, Math.max(SIDEBAR_WIDTH.min, Math.round(width)))

/** The width this device last left the side panel at. */
export function storedSidebarWidth() {
  const width = localPref<unknown>(PREF, SIDEBAR_WIDTH.normal)
  return typeof width === 'number' && Number.isFinite(width) ? clampWidth(width) : SIDEBAR_WIDTH.normal
}

/**
 * The side panel's right edge: dragged, it widens or narrows the panel; with the keyboard, the
 * arrows do (Shift for larger steps), Home and End go to the narrowest and widest; a double click
 * brings back the normal width. The width is remembered on this device once it is set.
 */
export function SidebarResizer({ width, onWidth, onResizing }: { width: number; onWidth: (width: number) => void; onResizing: (resizing: boolean) => void }) {
  const { t } = useTranslation('shell')
  // Ends a drag under way: also if the edge goes away mid-drag, so the page is never left unselectable.
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  function set(next: number) {
    const clamped = clampWidth(next)
    onWidth(clamped)
    setLocalPref(PREF, clamped)
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    e.preventDefault()
    const handle = e.currentTarget
    const pointer = e.pointerId
    const startX = e.clientX
    const start = width
    let latest = width
    handle.setPointerCapture(pointer)
    onResizing(true)
    // Text under the pointer isn't selected while it sweeps across the page.
    const selection = document.body.style.userSelect
    document.body.style.userSelect = 'none'
    const move = (ev: globalThis.PointerEvent) => {
      // The button was let go where the page didn't hear it, outside the window for instance.
      if (ev.buttons === 0) return end()
      latest = clampWidth(start + (ev.clientX - startX) * readingSign())
      onWidth(latest)
    }
    const end = () => {
      stop.current = null
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', end)
      handle.removeEventListener('pointercancel', end)
      handle.removeEventListener('lostpointercapture', end)
      if (handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer)
      document.body.style.userSelect = selection
      onResizing(false)
      setLocalPref(PREF, latest)
    }
    stop.current = end
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', end)
    handle.addEventListener('pointercancel', end)
    handle.addEventListener('lostpointercapture', end)
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = (e.shiftKey ? BIG_STEP : STEP) * readingSign()
    const next =
      e.key === 'ArrowRight' ? width + step : e.key === 'ArrowLeft' ? width - step : e.key === 'Home' ? SIDEBAR_WIDTH.min : e.key === 'End' ? SIDEBAR_WIDTH.max : null
    if (next === null) return
    e.preventDefault()
    set(next)
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t('nav.resize')}
      aria-valuenow={width}
      aria-valuemin={SIDEBAR_WIDTH.min}
      aria-valuemax={SIDEBAR_WIDTH.max}
      title={t('nav.resizeHint')}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDoubleClick={() => set(SIDEBAR_WIDTH.normal)}
      className="group/resize absolute inset-y-0 -end-1.5 z-10 flex w-3 cursor-col-resize touch-none justify-center outline-none max-[900px]:hidden"
    >
      <span className="h-full w-0.5 rounded-full bg-transparent transition-colors group-hover/resize:bg-line-strong group-focus-visible/resize:bg-accent group-active/resize:bg-accent" />
    </div>
  )
}
