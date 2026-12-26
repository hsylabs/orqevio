import type { Editor } from '@tiptap/core'
import { type SelectionBookmark, TextSelection, type Transaction } from '@tiptap/pm/state'
import { TableMap } from '@tiptap/pm/tables'
import { useEditorState } from '@tiptap/react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BetweenHorizontalEnd, BetweenHorizontalStart, BetweenVerticalEnd, BetweenVerticalStart, Ellipsis, GripHorizontal, GripVertical, ListFilter, Plus, TextAlignCenter, TextAlignEnd, TextAlignStart, Trash2 } from 'lucide-react'
import { type ComponentProps, type KeyboardEvent, type ReactNode, useEffect, useReducer, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuContent, MenuItem, MenuRoot, MenuSeparator, MenuTrigger } from '../../../components/ui/Menu'
import { cn } from '../../../lib/cn'
import { isRtl, reading, readingSign, readingViewStart, readingX, rtlAt } from '../../../lib/direction'
import { isConverting } from '../../../lib/ime'
import {
  type Align,
  alignColumns,
  canInsertRow,
  canMoveColumn,
  canMoveRow,
  cellAt,
  deleteColumns,
  deleteRows,
  deleteTable,
  infoAt,
  insertColumn,
  insertRow,
  moveColumn,
  moveRow,
  selectLine,
  spotOf,
  startAlign,
} from './table-commands'
import { changeOf } from './own-step'

/** The cell under the pointer: its table's position, row and column. */
type Hover = { pos: number; row: number; col: number }
type Open = 'bar' | 'row' | 'col' | null

const GAP = 8
/**
 * A row's or a column's handle: drawn 14 px across on the table's edge, pressed anywhere 24 px across
 * and 28 px along it (WCAG 2.5.8 asks for 24). It reaches out of the table more than into it, short of
 * a cell's text: cells are padded 7 px top and bottom, 11 px on the sides.
 */
const PILL = 14
const OUT = 17
const IN = 7
/** How far a row's handle reaches out of the table on its left: the table's block handle keeps clear of it (BlockControls). */
export const ROW_HANDLE_REACH = OUT
const ALONG = 28
/** The «+» along the bottom and the right of the table. */
const PLUS = 24
const PLUS_GAP = 2

/**
 * The controls of a table, as in Notion:
 * - a bar above the table with the cursor in it, also with the keyboard (Alt+F10) and on a phone;
 * - a handle on the row and the column under the pointer, with their menu;
 * - a «+» below and to the right, to add a row or a column at the end.
 */
export function TableControls({ editor, onView }: { editor: Editor; onView: (pos: number) => void }) {
  const { t } = useTranslation('docs')
  const root = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLElement | null>(null)
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      spot: e.isEditable ? spotOf(e.state) : null,
      // Text selected in a cell has the format menu.
      selectingText: e.state.selection instanceof TextSelection && !e.state.selection.empty,
      focused: e.isFocused,
      editable: e.isEditable,
    }),
  })
  // Without a pointer that hovers (a phone), there are no handles: nothing to keep the bar clear of.
  const touch = useRef(typeof matchMedia === 'function' && matchMedia('(hover: none)').matches).current
  const [hover, setHover] = useState<Hover | null>(null)
  const hoverRef = useRef<Hover | null>(null)
  hoverRef.current = hover
  const [open, setOpen] = useState<Open>(null)
  const openRef = useRef<Open>(null)
  openRef.current = open
  /** The bar's menu is closing: the bar stays until the menu has put the focus back. */
  const [barClosing, setBarClosing] = useState(false)
  /** Whether the bar's menu was opened from the keyboard, so closing it goes back to its button. */
  const byKeyboard = useRef(false)
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** The table's view was asked for: its dialog takes the focus as the menu closes. */
  const viewing = useRef(false)
  /** Whether a menu item ran, so the menu leaves the focus in the editor; and the selection to bring back if none did. */
  const acted = useRef(false)
  const before = useRef<SelectionBookmark | null>(null)
  const [said, setSaid] = useState('')

  // Placed over the editor, the controls follow the table as it moves: typing, scrolling, resizing.
  useEffect(() => {
    let frame = 0
    const later = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(redraw)
    }
    const changed = (event: { transaction: Transaction; appendedTransactions?: Transaction[] }) => {
      const change = changeOf(event)
      if (change.docChanged) {
        // What a handle's menu acts on, and the selection it gives back, follow the change: an
        // agent or another tab can change the page while the menu is open.
        before.current = before.current?.map(change.mapping) ?? null
        const h = hoverRef.current
        if (openRef.current === 'row' || openRef.current === 'col') {
          const pos = h && change.mapping.map(h.pos)
          if (h && pos !== null && infoAt(change.doc, pos)) setHover({ ...h, pos })
          else {
            setOpen(null)
            setHover(null)
          }
        } else {
          // The handles were for a row that may have moved: they come back with the pointer.
          setHover(null)
        }
      }
      later()
    }
    editor.on('transaction', changed)
    window.addEventListener('scroll', later, true)
    window.addEventListener('resize', later)
    const observer = new ResizeObserver(later)
    observer.observe(editor.view.dom)
    let el = root.current?.parentElement ?? null
    while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement
    scroller.current = el
    later()
    return () => {
      cancelAnimationFrame(frame)
      editor.off('transaction', changed)
      window.removeEventListener('scroll', later, true)
      window.removeEventListener('resize', later)
      observer.disconnect()
    }
  }, [editor])

  // The handles appear on the cell under a mouse or a pen; a finger has the bar.
  useEffect(() => {
    const dom = editor.view.dom
    // Just above the table whose handles are showing, up to the bar, or left of it where that room is
    // the editor's (in a list): the cell they are for. They stay while the pointer goes to a handle,
    // or a little past it; they don't come from there.
    const beside = (clientX: number, y: number) => {
      const x = readingX(clientX)
      const h = hoverRef.current
      let table: Node | null = null
      try {
        table = h && editor.view.nodeDOM(h.pos)
      } catch {
        return null
      }
      if (table instanceof HTMLElement && !(table instanceof HTMLTableElement)) table = table.querySelector('table')
      if (!(table instanceof HTMLTableElement)) return null
      const rect = reading(table.getBoundingClientRect())
      const view = reading((table.closest('.tableWrapper') ?? table).getBoundingClientRect())
      const left = Math.max(rect.left, view.left)
      const right = Math.min(rect.right, view.right)
      const within = (cell: Element, along: 'x' | 'y') => {
        const box = reading(cell.getBoundingClientRect())
        return along === 'x' ? x >= box.left && x < box.right : y >= box.top && y < box.bottom
      }
      if (x >= left && x < right && y >= rect.top - OUT - GAP && y < rect.top) return [...(table.rows[0]?.cells ?? [])].find((c) => within(c, 'x')) ?? null
      if (y >= rect.top && y < rect.bottom && x >= left - OUT - GAP && x < left) return [...(table.tBodies[0]?.rows ?? table.rows)].find((r) => within(r, 'y'))?.cells[0] ?? null
      return null
    }
    const move = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || !editor.isEditable) return
      // The row of totals under a table (TableTotals) is no cell of it: the handles stay as they were,
      // so the pointer can cross it to the «+» below.
      if ((event.target as Element | null)?.closest?.('.orq-table-totals')) return stay()
      const cell = (event.target as Element | null)?.closest?.('td, th') ?? beside(event.clientX, event.clientY)
      if (!cell || !dom.contains(cell)) return leave()
      stay()
      if (openRef.current) return
      const at = cellAt(editor.view, cell as HTMLElement)
      setHover((prev) => (at && prev && prev.pos === at.pos && prev.row === at.row && prev.col === at.col ? prev : at))
    }
    // Alt+F10 goes to the bar, as in other editors; Escape comes back. Selected text gives way to it.
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'F10' || !event.altKey || !spotOf(editor.state)) return
      event.preventDefault()
      const { selection } = editor.state
      if (selection instanceof TextSelection && !selection.empty) editor.commands.setTextSelection(selection.head)
      const first = () => bar.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
      if (bar.current) first()
      else requestAnimationFrame(() => requestAnimationFrame(first))
    }
    dom.addEventListener('pointermove', move)
    dom.addEventListener('pointerleave', leave)
    dom.addEventListener('keydown', key)
    return () => {
      dom.removeEventListener('pointermove', move)
      dom.removeEventListener('pointerleave', leave)
      dom.removeEventListener('keydown', key)
      clearTimeout(leaving.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor])

  // A screen reader hears how to reach the bar once, on coming into a table: not on coming back from the bar.
  const inside = state.focused || open !== null || Boolean(root.current?.contains(document.activeElement))
  const inTable = inside && state.spot ? state.spot.pos : null
  useEffect(() => setSaid(inTable === null ? '' : t('editor.table.hint')), [inTable === null, t])

  function stay() {
    clearTimeout(leaving.current)
  }
  function leave() {
    clearTimeout(leaving.current)
    // With the pointer on a handle, a «+» or the bar, the handles stay, however long it rests there.
    // Asked when the time is up: React tells of the pointer coming onto a control before the editor
    // tells of it leaving the text, which starts the timer again.
    leaving.current = setTimeout(() => {
      if (!openRef.current && !root.current?.querySelector(':hover') && !editor.view.dom.querySelector('td:hover, th:hover')) setHover(null)
    }, 250)
  }

  /** Where the table is on screen, as the controls are placed: the part of it in view when it scrolls sideways. */
  function measure(pos: number) {
    const around = root.current?.getBoundingClientRect()
    // Measured along the line (reading): `left` is where the table's lines start.
    const base = around && reading(around)
    let wrapper: Node | null = null
    try {
      wrapper = editor.view.nodeDOM(pos)
    } catch {
      return null
    }
    const table = wrapper instanceof HTMLTableElement ? wrapper : wrapper instanceof HTMLElement ? wrapper.querySelector('table') : null
    if (!base || !(wrapper instanceof HTMLElement) || !table) return null
    const box = reading(wrapper.getBoundingClientRect())
    const rect = reading(table.getBoundingClientRect())
    return { base, table, top: rect.top, bottom: rect.bottom, left: Math.max(rect.left, box.left), right: Math.min(rect.right, box.right) }
  }

  /**
   * Where the bar goes, from its height: above the table, clear of the room its columns' handles take
   * there. With no room above, at the top of the view while the table scrolls under it, down to its
   * last row; but not over the columns' handles while they are in view: under the table then, below
   * its «+», or with no room there either, over the table, clear of that «+» and of the rows being
   * edited: above them, or else under them.
   */
  function barTop(g: NonNullable<ReturnType<typeof measure>>, height: number, s: NonNullable<ReturnType<typeof spotOf>>) {
    const box = scroller.current?.getBoundingClientRect()
    const viewTop = Math.max(0, box?.top ?? 0) + GAP
    const viewBottom = Math.min(box?.bottom ?? window.innerHeight, window.innerHeight) - GAP
    const above = g.top - (touch ? 0 : OUT) - GAP - height
    if (above >= viewTop) return above
    const pinned = Math.min(viewTop, g.bottom - height)
    // The columns' handles out of view above: nothing there to keep clear of.
    if (touch || g.top + IN < viewTop - GAP) return pinned
    const below = g.bottom + PLUS_GAP + PLUS + GAP
    if (below + height <= viewBottom) return below
    const high = Math.max(viewTop, g.top + IN + GAP)
    const low = Math.min(viewBottom, g.bottom) - height
    const first = g.table.rows[s.top]?.getBoundingClientRect()
    const last = g.table.rows[s.bottom - 1]?.getBoundingClientRect()
    if (first && first.top - GAP - height >= high) return first.top - GAP - height
    if (last && last.bottom + GAP <= low) return last.bottom + GAP
    return Math.max(low, pinned)
  }

  function menuChange(o: boolean, which: Open) {
    setOpen((current) => (o ? which : current === which ? null : current))
    if (!o && which === 'bar') setBarClosing(true)
  }

  /** Where the focus goes as a menu closes: what was there stays until then, or it would have nowhere to go. */
  function closeFocus(event: Event, which: Open) {
    const ran = acted.current
    const bookmark = before.current
    const keyboard = byKeyboard.current
    acted.current = false
    before.current = null
    byKeyboard.current = false
    if (viewing.current) {
      viewing.current = false
      setBarClosing(false)
      setHover(null)
      event.preventDefault()
      return
    }
    if (which === 'bar') {
      setBarClosing(false)
      // The pointer went from the bar into its menu, with no leaving the bar to tell of: the handles go
      // if it isn't on a cell or a control any more.
      leave()
      // After an action, the editor, where it worked. Closed without one: the menu's button from the keyboard, the editor with a pointer.
      if (!ran && keyboard) return
      event.preventDefault()
      editor.view.focus()
      return
    }
    setHover(null)
    event.preventDefault()
    if (ran) return editor.view.focus()
    // A handle's menu closed without an action gives back the selection it took.
    editor
      .chain()
      .focus(undefined, { scrollIntoView: false })
      .command(({ tr }) => {
        try {
          if (bookmark) tr.setSelection(bookmark.resolve(tr.doc))
        } catch {
          // The page changed under the menu: the cursor stays where the change left it.
        }
        return true
      })
      .run()
  }

  /** A cell on screen by its row and column in the table, merged cells (pasted from a page) included. */
  function cellDom(pos: number, row: number, col: number) {
    const table = editor.state.doc.nodeAt(pos)
    if (table?.type.spec.tableRole !== 'table') return null
    const map = TableMap.get(table)
    const at = map.map[row * map.width + col]
    const dom = at === undefined ? null : editor.view.nodeDOM(pos + 1 + at)
    return dom instanceof HTMLElement ? dom : null
  }

  const act = (run: () => unknown) => () => {
    acted.current = true
    run()
  }

  const spot = state.spot
  const showBar = Boolean(spot && !state.selectingText && (state.focused || open === 'bar' || barClosing || root.current?.contains(document.activeElement)))
  const plusAt = hover?.pos ?? (showBar ? spot!.pos : null)
  // With a menu open, a click outside it only closes it, as anywhere else.
  const live = open === null ? 'pointer-events-auto' : ''

  return (
    <div ref={root} className="pointer-events-none absolute inset-0 z-30 print:hidden">
      <div aria-live="polite" className="sr-only">
        {said}
      </div>
      {state.editable && hover && renderHandles(hover)}
      {state.editable && plusAt !== null && renderPlus(plusAt)}
      {/* Last, over the rest where it has to sit on the table: its buttons take the clicks. */}
      {showBar && renderBar()}
    </div>
  )

  // Render functions, not components: a component made in here would be a new one on every render,
  // and its open menu would close.
  /** The table sorted, filtered, by month or on a calendar, without changing it. */
  function view(pos: number) {
    viewing.current = true
    onView(pos)
  }

  function renderBar() {
    const s = spot!
    const g = measure(s.pos)
    if (!g) return null
    const y = barTop(g, bar.current?.offsetHeight ?? 36, s)
    const align = s.align ?? startAlign(editor, s.pos)
    // Its own direction: a table in a quote may go the other way from the app.
    const rtl = rtlAt(editor.view.nodeDOM(s.pos))
    const sign = rtl ? -1 : 1
    const rows = s.bottom - s.top
    const columns = s.right - s.left
    const aligns: Array<[Align, string, ReactNode]> = [
      ['left', t('editor.table.alignLeft'), <TextAlignStart key="l" />],
      ['center', t('editor.table.alignCenter'), <TextAlignCenter key="c" />],
      ['right', t('editor.table.alignRight'), <TextAlignEnd key="r" />],
    ]

    function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
      // Keys in the open menu, which React passes up through it, are the menu's.
      if (!event.currentTarget.contains(event.target as Node)) return
      if (event.key === 'Escape' && !isConverting(event)) {
        event.preventDefault()
        // Now and once: TipTap's focus command focuses Safari again a frame later, which took the
        // focus back from a key pressed right after, such as Alt+F10 to come back to the bar.
        editor.view.focus()
        editor.commands.scrollIntoView()
        return
      }
      const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
      const next = ({ ArrowRight: at + readingSign(), ArrowLeft: at - readingSign(), Home: 0, End: buttons.length - 1 } as Record<string, number>)[event.key]
      if (next === undefined) return
      event.preventDefault()
      buttons[(next + buttons.length) % buttons.length]?.focus()
    }

    return (
      <div
        ref={bar}
        role="toolbar"
        aria-label={t('editor.table.toolbar')}
        // Its Escape goes back to the text, and doesn't close the card or dialog it is in.
        data-own-escape
        aria-keyshortcuts="Alt+F10"
        onKeyDown={onKeyDown}
        onFocus={redraw}
        onBlur={redraw}
        // The handles stay while the pointer goes over the bar, as they do over the room just under it.
        onPointerEnter={stay}
        onPointerLeave={leave}
        // A click keeps the cursor in the editor, on a phone the keyboard too. Not in the open menu.
        onMouseDown={(e) => e.currentTarget.contains(e.target as Node) && e.preventDefault()}
        className={cn('animate-pop absolute flex items-center gap-0.5 rounded-[12px] border border-line bg-surface p-1 shadow-lg', live)}
        style={{ top: y - g.base.top, insetInlineStart: g.left - g.base.left }}
      >
        <Tool label={t('editor.table.rowAbove')} disabled={!canInsertRow(s, s.top)} onClick={() => insertRow(editor, s.pos, s.top, s.left)}>
          <BetweenHorizontalStart />
        </Tool>
        <Tool label={t('editor.table.rowBelow')} onClick={() => insertRow(editor, s.pos, s.bottom, s.left)}>
          <BetweenHorizontalEnd />
        </Tool>
        <Tool label={t('editor.table.columnLeft')} onClick={() => insertColumn(editor, s.pos, rtl ? s.right : s.left, s.top)}>
          <BetweenVerticalStart />
        </Tool>
        <Tool label={t('editor.table.columnRight')} onClick={() => insertColumn(editor, s.pos, rtl ? s.left : s.right, s.top)}>
          <BetweenVerticalEnd />
        </Tool>
        <span className="mx-0.5 h-5 w-px bg-line" />
        {aligns.map(([value, label, icon]) => (
          <Tool key={value} label={label} active={align === value} onClick={() => alignColumns(editor, s.pos, s.left, s.right, value)}>
            {icon}
          </Tool>
        ))}
        <span className="mx-0.5 h-5 w-px bg-line" />
        <MenuRoot open={open === 'bar'} onOpenChange={(o) => menuChange(o, 'bar')}>
          <MenuTrigger asChild>
            <Tool
              label={t('editor.table.more')}
              onPointerDown={() => (byKeyboard.current = false)}
              onKeyDown={(e) => (byKeyboard.current = ['Enter', ' ', 'ArrowDown'].includes(e.key))}
            >
              <Ellipsis />
            </Tool>
          </MenuTrigger>
          <MenuContent align="start" onCloseAutoFocus={(e) => closeFocus(e, 'bar')}>
            <MenuItem icon={<ListFilter />} onSelect={() => view(s.pos)}>
              {t('editor.table.view.open')}
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={<ArrowUp />} disabled={rows !== 1 || !canMoveRow(s, s.top, s.top - 1)} onSelect={act(() => moveRow(editor, s.pos, s.top, s.top - 1))}>
              {t('editor.table.moveRowUp')}
            </MenuItem>
            <MenuItem icon={<ArrowDown />} disabled={rows !== 1 || !canMoveRow(s, s.top, s.top + 1)} onSelect={act(() => moveRow(editor, s.pos, s.top, s.top + 1))}>
              {t('editor.table.moveRowDown')}
            </MenuItem>
            <MenuItem icon={<ArrowLeft />} disabled={columns !== 1 || !canMoveColumn(s, s.left, s.left - sign)} onSelect={act(() => moveColumn(editor, s.pos, s.left, s.left - sign))}>
              {t('editor.table.moveColumnLeft')}
            </MenuItem>
            <MenuItem icon={<ArrowRight />} disabled={columns !== 1 || !canMoveColumn(s, s.left, s.left + sign)} onSelect={act(() => moveColumn(editor, s.pos, s.left, s.left + sign))}>
              {t('editor.table.moveColumnRight')}
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={<Trash2 />} danger disabled={rows >= s.rows} onSelect={act(() => deleteRows(editor, s.pos, s.top, s.bottom, s.left))}>
              {t('editor.table.deleteRows', { count: rows })}
            </MenuItem>
            <MenuItem icon={<Trash2 />} danger disabled={columns >= s.columns} onSelect={act(() => deleteColumns(editor, s.pos, s.left, s.right, s.top))}>
              {t('editor.table.deleteColumns', { count: columns })}
            </MenuItem>
            <MenuItem icon={<Trash2 />} danger onSelect={act(() => deleteTable(editor, s.pos))}>
              {t('editor.table.deleteTable')}
            </MenuItem>
          </MenuContent>
        </MenuRoot>
      </div>
    )
  }

  function renderHandles(h: Hover) {
    const info = infoAt(editor.state.doc, h.pos)
    const g = measure(h.pos)
    const row = g?.table.rows[h.row]
    const cell = cellDom(h.pos, 0, h.col)
    if (!info || !g || !row || !cell) return null
    const r = row.getBoundingClientRect()
    const c = reading(cell.getBoundingClientRect())
    const columnInView = c.right > g.left && c.left < g.right
    // A main click selects what the menu acts on; another button opens no menu.
    const take = (line: { row: number } | { col: number }) => (event: { button: number; ctrlKey: boolean }) => {
      if (event.button !== 0 || event.ctrlKey) return
      before.current = editor.state.selection.getBookmark()
      selectLine(editor, h.pos, line)
    }
    // The button is what can be pressed; the pill in it, what shows, on the table's edge.
    const handle = 'group absolute flex'
    const pill =
      'grid place-items-center rounded-[6px] border border-line bg-surface text-ink-3 shadow-sm group-hover:bg-hover group-hover:text-ink group-data-[state=open]:bg-accent-soft group-data-[state=open]:text-accent [&_svg]:size-[15px]'
    const hold = { onPointerEnter: stay, onPointerLeave: leave }

    return (
      <>
        <MenuRoot open={open === 'row'} onOpenChange={(o) => menuChange(o, 'row')}>
          <MenuTrigger asChild>
            <button
              type="button"
              tabIndex={-1}
              aria-label={t('editor.table.rowMenu')}
              title={t('editor.table.rowMenu')}
              className={cn(handle, 'items-center justify-end', live)}
              style={{ width: OUT + IN, height: ALONG, insetInlineStart: g.left - g.base.left - OUT, top: r.top - g.base.top + r.height / 2 - ALONG / 2 }}
              onPointerDown={take({ row: h.row })}
              {...hold}
            >
              <span className={pill} style={{ width: PILL, height: ALONG - 4 }}>
                <GripVertical />
              </span>
            </button>
          </MenuTrigger>
          <MenuContent align="start" side={isRtl() ? 'left' : 'right'} onCloseAutoFocus={(e) => closeFocus(e, 'row')}>
            <MenuItem icon={<BetweenHorizontalStart />} disabled={!canInsertRow(info, h.row)} onSelect={act(() => insertRow(editor, h.pos, h.row, 0))}>
              {t('editor.table.rowAbove')}
            </MenuItem>
            <MenuItem icon={<BetweenHorizontalEnd />} onSelect={act(() => insertRow(editor, h.pos, h.row + 1, 0))}>
              {t('editor.table.rowBelow')}
            </MenuItem>
            <MenuItem icon={<ArrowUp />} disabled={!canMoveRow(info, h.row, h.row - 1)} onSelect={act(() => moveRow(editor, h.pos, h.row, h.row - 1))}>
              {t('editor.table.moveRowUp')}
            </MenuItem>
            <MenuItem icon={<ArrowDown />} disabled={!canMoveRow(info, h.row, h.row + 1)} onSelect={act(() => moveRow(editor, h.pos, h.row, h.row + 1))}>
              {t('editor.table.moveRowDown')}
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={<Trash2 />} danger disabled={info.rows === 1} onSelect={act(() => deleteRows(editor, h.pos, h.row, h.row + 1, h.col))}>
              {t('editor.table.deleteRows', { count: 1 })}
            </MenuItem>
          </MenuContent>
        </MenuRoot>
        {columnInView && (
          <MenuRoot open={open === 'col'} onOpenChange={(o) => menuChange(o, 'col')}>
            <MenuTrigger asChild>
              <button
                type="button"
                tabIndex={-1}
                aria-label={t('editor.table.columnMenu')}
                title={t('editor.table.columnMenu')}
                className={cn(handle, 'items-end justify-center', live)}
                style={{
                  width: ALONG,
                  height: OUT + IN,
                  insetInlineStart: Math.min(Math.max(c.left + c.width / 2, g.left + ALONG / 2), g.right - ALONG / 2) - g.base.left - ALONG / 2,
                  top: g.top - g.base.top - OUT,
                }}
                onPointerDown={take({ col: h.col })}
                {...hold}
              >
                <span className={pill} style={{ width: ALONG - 4, height: PILL }}>
                  <GripHorizontal />
                </span>
              </button>
            </MenuTrigger>
            <MenuContent align="start" onCloseAutoFocus={(e) => closeFocus(e, 'col')}>
              <MenuItem icon={<ListFilter />} onSelect={() => view(h.pos)}>
                {t('editor.table.view.open')}
              </MenuItem>
              <MenuSeparator />
              <MenuItem icon={<BetweenVerticalStart />} onSelect={act(() => insertColumn(editor, h.pos, rtlAt(editor.view.nodeDOM(h.pos)) ? h.col + 1 : h.col, 0))}>
                {t('editor.table.columnLeft')}
              </MenuItem>
              <MenuItem icon={<BetweenVerticalEnd />} onSelect={act(() => insertColumn(editor, h.pos, rtlAt(editor.view.nodeDOM(h.pos)) ? h.col : h.col + 1, 0))}>
                {t('editor.table.columnRight')}
              </MenuItem>
              <MenuItem icon={<ArrowLeft />} disabled={!canMoveColumn(info, h.col, h.col - (rtlAt(editor.view.nodeDOM(h.pos)) ? -1 : 1))} onSelect={act(() => moveColumn(editor, h.pos, h.col, h.col - (rtlAt(editor.view.nodeDOM(h.pos)) ? -1 : 1)))}>
                {t('editor.table.moveColumnLeft')}
              </MenuItem>
              <MenuItem icon={<ArrowRight />} disabled={!canMoveColumn(info, h.col, h.col + (rtlAt(editor.view.nodeDOM(h.pos)) ? -1 : 1))} onSelect={act(() => moveColumn(editor, h.pos, h.col, h.col + (rtlAt(editor.view.nodeDOM(h.pos)) ? -1 : 1)))}>
                {t('editor.table.moveColumnRight')}
              </MenuItem>
              <MenuSeparator />
              <MenuItem icon={<TextAlignStart />} onSelect={act(() => alignColumns(editor, h.pos, h.col, h.col + 1, 'left'))}>
                {t('editor.table.alignLeft')}
              </MenuItem>
              <MenuItem icon={<TextAlignCenter />} onSelect={act(() => alignColumns(editor, h.pos, h.col, h.col + 1, 'center'))}>
                {t('editor.table.alignCenter')}
              </MenuItem>
              <MenuItem icon={<TextAlignEnd />} onSelect={act(() => alignColumns(editor, h.pos, h.col, h.col + 1, 'right'))}>
                {t('editor.table.alignRight')}
              </MenuItem>
              <MenuSeparator />
              <MenuItem icon={<Trash2 />} danger disabled={info.columns === 1} onSelect={act(() => deleteColumns(editor, h.pos, h.col, h.col + 1, h.row))}>
                {t('editor.table.deleteColumns', { count: 1 })}
              </MenuItem>
            </MenuContent>
          </MenuRoot>
        )}
      </>
    )
  }

  function renderPlus(pos: number) {
    const info = infoAt(editor.state.doc, pos)
    const g = measure(pos)
    if (!info || !g) return null
    const button =
      'absolute grid place-items-center rounded-[6px] text-ink-4 transition-colors hover:bg-hover hover:text-ink-2 [&_svg]:size-[15px]'
    const hold = { onPointerEnter: stay, onPointerLeave: leave, onMouseDown: (e: { preventDefault(): void }) => e.preventDefault() }
    // The one on the right as wide as the room the page leaves it, where the table fills the page's
    // width (a phone): more would make the page scroll sideways.
    const s = scroller.current
    const view = s?.getBoundingClientRect()
    // Where what is in view ends, along the line.
    const edge = view ? (isRtl() ? -(view.left + s!.clientLeft) : view.left + s!.clientLeft + s!.clientWidth) : readingViewStart() + document.documentElement.clientWidth
    const side = Math.max(16, Math.min(PLUS, edge - g.right - PLUS_GAP))
    return (
      <>
        <button
          type="button"
          tabIndex={-1}
          aria-label={t('editor.table.addRow')}
          title={t('editor.table.addRow')}
          className={cn(button, live)}
          style={{ insetInlineStart: g.left - g.base.left, top: g.bottom - g.base.top + PLUS_GAP, width: g.right - g.left, height: PLUS }}
          onClick={() => insertRow(editor, pos, info.rows, 0)}
          {...hold}
        >
          <Plus />
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label={t('editor.table.addColumn')}
          title={t('editor.table.addColumn')}
          className={cn(button, live)}
          style={{ insetInlineStart: g.right - g.base.left + PLUS_GAP, top: g.top - g.base.top, width: side, height: g.bottom - g.top }}
          onClick={() => insertColumn(editor, pos, info.columns, 0)}
          {...hold}
        >
          <Plus />
        </button>
      </>
    )
  }
}

/** A button of the bar; also the trigger of its menu, which passes it its props. Arrows move between them. */
function Tool({ label, active, children, ...rest }: ComponentProps<'button'> & { label: string; active?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      tabIndex={-1}
      {...rest}
      className="grid h-7 min-w-7 place-items-center rounded-[7px] px-1 text-ink-2 transition-colors hover:bg-hover hover:text-ink disabled:pointer-events-none disabled:opacity-35 aria-pressed:bg-accent-soft aria-pressed:text-accent [&_svg]:size-[15px]"
    >
      {children}
    </button>
  )
}
