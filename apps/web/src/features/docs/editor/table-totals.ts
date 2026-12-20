import { type Editor, Extension } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { type EditorState, Plugin, PluginKey } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import i18next, { t } from 'i18next'
import { localPref, setLocalPref } from '../../../lib/theme'
import { icon } from './svg-icons'
import { type ColumnTotal, TOTAL_MODES, type TotalMode, columnsOf, decimalSignOf, defaultModeOf, modesOf, totalOf } from './totals'

/**
 * A row of totals under each table of a page, as in Notion: the sum of a column of numbers unless
 * another calculation was chosen for it (an average, a count, none). It is the editor's own: it never
 * reaches the Markdown, which stays the table, and the choices are remembered in this browser only.
 *
 * Drawn as the table's <tfoot>, so its cells take the columns' widths and scroll with the table; the
 * table's node view leaves alone what is outside its rows (TableView.ignoreMutation), and the editor
 * neither selects nor reads anything there.
 */

export interface TableTotalsOptions {
  /** What the choices are remembered by: the page's id. */
  scope: string
}

export interface TableTotalsStorage {
  /** Opens the menu of a column's calculations, under its button (TableTotalsMenu). */
  open: ((button: HTMLButtonElement) => void) | null
  /** Draws the totals again, after a calculation was chosen. */
  refresh: (() => void) | null
}

export const totalsStorage = (editor: Editor) => (editor.storage as unknown as { tableTotals?: TableTotalsStorage }).tableTotals

type Choices = Record<string, TotalMode>

const prefKey = (scope: string) => `tableTotals.${scope}`

/** The calculations chosen for the columns of a page's tables, by column name. */
export function choicesOf(scope: string): Choices {
  const stored = localPref<unknown>(prefKey(scope), null)
  const choices: Choices = Object.create(null)
  if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
    for (const [key, mode] of Object.entries(stored)) if ((TOTAL_MODES as readonly unknown[]).includes(mode)) choices[key] = mode as TotalMode
  }
  return choices
}

/** Remembers the calculation of a column, in this browser. */
export function chooseTotal(scope: string, key: string, mode: TotalMode) {
  setLocalPref(prefKey(scope), { ...choicesOf(scope), [key]: mode })
}

/** What a column's button stands for, for its menu. */
export interface TotalButton {
  scope: string
  column: ColumnTotal
  /** Its name as said: its header, or its place. */
  name: string
  mode: TotalMode
  modes: TotalMode[]
}

const buttons = new WeakMap<HTMLButtonElement, TotalButton>()

/** The column a totals button is for, as last drawn. */
export const totalButton = (button: HTMLButtonElement) => buttons.get(button) ?? null

const locale = () => i18next.resolvedLanguage || i18next.language || 'en'

/** The calculation a column shows: the one chosen for it, if it can, or the sum of its numbers. */
function modeOf(column: ColumnTotal, choices: Choices): TotalMode {
  const chosen = choices[column.key]
  return chosen && modesOf(column.figures).includes(chosen) ? chosen : defaultModeOf(column.figures)
}

/** The table element of a table's node view. */
function tableElement(view: EditorView, pos: number): HTMLTableElement | null {
  let dom: globalThis.Node | null = null
  try {
    dom = view.nodeDOM(pos)
  } catch {
    return null
  }
  if (dom instanceof HTMLTableElement) return dom
  return dom instanceof HTMLElement ? dom.querySelector<HTMLTableElement>(':scope > table') : null
}

/** The totals row of a table, made the first time; the editor's events stop at it. */
function footOf(table: HTMLTableElement, open: (button: HTMLButtonElement) => void) {
  const found = [...table.children].find((child): child is HTMLTableSectionElement => child.localName === 'tfoot' && child.classList.contains('orq-table-totals'))
  if (found) return found
  const foot = table.createTFoot()
  foot.className = 'orq-table-totals'
  foot.setAttribute('contenteditable', 'false')
  // A press leaves the cursor and the focus where they were; the keys are the buttons', not the editor's.
  foot.addEventListener('mousedown', (event) => event.preventDefault())
  foot.addEventListener('keydown', (event) => event.stopPropagation())
  foot.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest?.('button')
    if (button instanceof HTMLButtonElement && foot.contains(button)) open(button)
  })
  return foot
}

/** A column's button: its calculation and figure, or, with none, an offer to choose one. */
function paint(button: HTMLButtonElement, shown: TotalButton) {
  buttons.set(button, shown)
  const value = totalOf(shown.column.figures, shown.mode, locale())
  const mode = document.createElement('span')
  mode.className = 'orq-total-mode'
  mode.textContent = value === null ? t('docs:editor.table.totals.calculate') : t(`docs:editor.table.totals.${shown.mode}`)
  const parts: globalThis.Node[] = [mode]
  if (value !== null) {
    const figure = document.createElement('span')
    figure.className = 'orq-total-value'
    figure.textContent = value
    parts.push(document.createTextNode(' '), figure)
  }
  parts.push(icon('chevron', 'orq-total-chevron'))
  button.replaceChildren(...parts)
  button.classList.toggle('is-empty', value === null)
  button.setAttribute('aria-label', t('docs:editor.table.totals.label', { column: shown.name, shown: value === null ? mode.textContent : `${mode.textContent} ${value}` }))
}

/** Draws the totals of a table, or takes them away when none of its columns has numbers or a calculation. */
function draw(table: HTMLTableElement, node: PMNode, scope: string, open: (button: HTMLButtonElement) => void) {
  const choices = choicesOf(scope)
  const columns = columnsOf(node, decimalSignOf(locale()))
  const modes = columns.map((column) => modeOf(column, choices))
  if (!columns.some((column, i) => column.figures.numeric || modes[i] !== 'none')) {
    for (const foot of table.querySelectorAll(':scope > tfoot.orq-table-totals')) foot.remove()
    return
  }
  const foot = footOf(table, open)
  const row = foot.rows[0] ?? foot.insertRow()
  while (row.cells.length > columns.length) row.deleteCell(-1)
  columns.forEach((column, i) => {
    const cell = row.cells[i] ?? row.insertCell()
    cell.style.textAlign = column.align ?? ''
    const name = column.header || t('docs:editor.table.totals.column', { n: i + 1 })
    paint(buttonOf(cell), { scope, column, name, mode: modes[i]!, modes: modesOf(column.figures) })
  })
}

/** The button of a cell of the totals row, made the first time: the same one is drawn again. */
function buttonOf(cell: HTMLTableCellElement) {
  const found = cell.firstElementChild
  if (found instanceof HTMLButtonElement) return found
  const button = document.createElement('button')
  button.type = 'button'
  button.setAttribute('aria-haspopup', 'menu')
  button.setAttribute('aria-expanded', 'false')
  cell.replaceChildren(button)
  return button
}

/** Keeps the totals of every table of the page drawn as it changes. */
class TotalsView {
  /** The node and the round each table was last drawn with: an unchanged table is not drawn again. */
  private drawn = new WeakMap<HTMLTableElement, { node: PMNode; round: number }>()
  private round = 0

  constructor(
    private view: EditorView,
    private scope: string,
    private storage: TableTotalsStorage,
  ) {
    storage.refresh = this.refresh
    i18next.on('languageChanged', this.refresh)
    this.drawAll()
  }

  update(view: EditorView, prev: EditorState) {
    this.view = view
    if (view.state.doc !== prev.doc) this.drawAll()
  }

  private refresh = () => {
    this.round++
    this.drawAll()
  }

  private open = (button: HTMLButtonElement) => this.storage.open?.(button)

  private drawAll() {
    const view = this.view
    view.state.doc.descendants((node, pos) => {
      if (node.type.spec.tableRole !== 'table') return !node.isTextblock && !node.isAtom
      const table = tableElement(view, pos)
      if (!table) return false
      const last = this.drawn.get(table)
      if (last?.node === node && last.round === this.round) return false
      this.drawn.set(table, { node, round: this.round })
      draw(table, node, this.scope, this.open)
      return false
    })
  }

  destroy() {
    if (this.storage.refresh === this.refresh) this.storage.refresh = null
    i18next.off('languageChanged', this.refresh)
  }
}

export const tableTotalsKey = new PluginKey('tableTotals')

export const TableTotals = Extension.create<TableTotalsOptions, TableTotalsStorage>({
  name: 'tableTotals',
  addOptions: () => ({ scope: '' }),
  addStorage: () => ({ open: null, refresh: null }),
  addProseMirrorPlugins() {
    const { scope } = this.options
    const storage = this.storage
    return [new Plugin({ key: tableTotalsKey, view: (view) => new TotalsView(view, scope, storage) })]
  },
})
