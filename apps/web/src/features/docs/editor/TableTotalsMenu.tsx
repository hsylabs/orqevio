import type { Editor } from '@tiptap/core'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuContent, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuRoot, MenuTrigger } from '../../../components/ui/Menu'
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

  function closeFocus(event: Event) {
    event.preventDefault()
    const back = before.current
    before.current = null
    if (editor.isDestroyed) return
    if (back === editor.view.dom) editor.view.focus()
    else if (back instanceof HTMLElement && back !== document.body && back.isConnected) back.focus({ preventScroll: true })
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
            <MenuContent align={shown.column.align === 'right' ? 'end' : 'start'} onCloseAutoFocus={closeFocus}>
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
