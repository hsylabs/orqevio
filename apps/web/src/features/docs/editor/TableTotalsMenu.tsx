import type { Editor } from '@tiptap/core'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuContent, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuRoot, MenuTrigger } from '../../../components/ui/Menu'
import { isRtl } from '../../../lib/direction'
import { chooseTotal, totalButton, totalsStorage } from './table-totals'
import type { TotalMode } from './totals'

/**
 * The menu of a column's calculations, opened from its button in the totals row under a table: a
 * sum, an average, a count or none, the one shown ticked. The choice is remembered in this browser;
 * the focus goes back where it was.
 */
export function TableTotalsMenu({ editor }: { editor: Editor }) {
  const { t } = useTranslation('docs')
  const root = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState<HTMLButtonElement | null>(null)
  const openRef = useRef<HTMLButtonElement | null>(null)
  openRef.current = open
  /** What had the focus as the menu opened: the editor after a click, the button from the keyboard. */
  const before = useRef<Element | null>(null)

  useEffect(() => {
    const storage = totalsStorage(editor)
    if (!storage) return
    storage.open = (button) => {
      if (openRef.current === button) return setOpen(null)
      before.current = document.activeElement
      setOpen(button)
    }
    // An agent or another tab can change the page while the menu is open: gone with its table, it closes.
    const changed = () => {
      if (openRef.current && !openRef.current.isConnected) setOpen(null)
    }
    editor.on('transaction', changed)
    return () => {
      storage.open = null
      editor.off('transaction', changed)
    }
  }, [editor])

  // Its button says its menu is open.
  useEffect(() => {
    if (!open) return
    open.setAttribute('aria-expanded', 'true')
    return () => open.setAttribute('aria-expanded', 'false')
  }, [open])

  // Opened from the keyboard, the calculation shown has the focus, as in a list of options: wherever
  // the menu puts it as it opens, until a key or the pointer is used.
  useEffect(() => {
    if (!open || before.current !== open) return
    const checked = () => {
      const item = document.querySelector<HTMLElement>('.orq-totals-menu [role="menuitemradio"][data-state="checked"]')
      if (item && item.closest('[role="menu"]')?.contains(document.activeElement) && document.activeElement !== item) item.focus({ preventScroll: true })
    }
    const frame = requestAnimationFrame(checked)
    const stop = () => {
      document.removeEventListener('focusin', checked)
      document.removeEventListener('keydown', stop, true)
      document.removeEventListener('pointerdown', stop, true)
    }
    document.addEventListener('focusin', checked)
    document.addEventListener('keydown', stop, true)
    document.addEventListener('pointerdown', stop, true)
    return () => {
      cancelAnimationFrame(frame)
      stop()
    }
  }, [open])

  function closeFocus(event: Event) {
    event.preventDefault()
    const back = before.current
    before.current = null
    if (editor.isDestroyed) return
    if (back instanceof HTMLElement && back !== document.body && back !== editor.view.dom && back.isConnected) back.focus({ preventScroll: true })
    // Back to the text: where the menu was opened from with a click, or when the choice took the row away.
    else if (back === editor.view.dom || (back instanceof Element && back.closest('.orq-table-totals'))) editor.view.focus()
  }

  const shown = open ? totalButton(open) : null
  let rect: { top: number; left: number; width: number; height: number } | null = null
  if (open && shown && root.current) {
    const base = root.current.getBoundingClientRect()
    const box = open.getBoundingClientRect()
    rect = { top: box.top - base.top, left: box.left - base.left, width: box.width, height: box.height }
  }

  return (
    <div ref={root} className="pointer-events-none absolute inset-0 z-30 print:hidden">
      {open && shown && rect && (
        <div className="absolute" style={rect}>
          <MenuRoot open onOpenChange={(value) => !value && setOpen(null)}>
            <MenuTrigger asChild>
              <span aria-hidden="true" aria-label={t('editor.table.totals.menu', { column: shown.name })} className="pointer-events-none absolute inset-0" />
            </MenuTrigger>
            <MenuContent align={(shown.column.align === 'right') !== isRtl() ? 'end' : 'start'} className="orq-totals-menu" onCloseAutoFocus={closeFocus}>
              <MenuLabel>{t('editor.table.totals.menu', { column: shown.name })}</MenuLabel>
              <MenuRadioGroup
                value={shown.mode}
                onValueChange={(mode) => {
                  chooseTotal(shown.scope, shown.column.key, mode as TotalMode)
                  totalsStorage(editor)?.refresh?.()
                }}
              >
                {shown.modes.map((mode) => (
                  <MenuRadioItem key={mode} value={mode}>
                    {t(`editor.table.totals.${mode}`)}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuContent>
          </MenuRoot>
        </div>
      )}
    </div>
  )
}
