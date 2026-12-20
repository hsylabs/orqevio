import type { Node as PMNode } from '@tiptap/pm/model'
import { TableMap } from '@tiptap/pm/tables'

/**
 * The figures under a table: each column read as numbers the way people write them («2», «1,5»,
 * «1.234,50 €», «3 h») and their sum, average or count. Nothing here is saved: the Markdown stays
 * the table, as agents and GitHub read it.
 */

export const TOTAL_MODES = ['sum', 'average', 'count', 'none'] as const
export type TotalMode = (typeof TOTAL_MODES)[number]

/** The sign a number writes its decimals with. */
export type DecimalSign = ',' | '.'

/** The decimal sign of a language: «1,5» in Spanish, «1.5» in English. */
export function decimalSignOf(locale: string): DecimalSign {
  try {
    return new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === 'decimal')?.value === ',' ? ',' : '.'
  } catch {
    return '.'
  }
}

/**
 * A number as written in a cell: a sign, a currency before it or a unit after it («€», «%», «h»,
 * «km»), and digits that a space, a dot or a comma groups by thousands. `body` is the digits with
 * their separators, still to be read.
 */
const CELL = /^([-+\u2212])?\s*(\p{Sc})?(\s*)([-+\u2212])?(\d(?:[\d.,'’\u00A0\u202F\u2009 ]*\d)?|[.,]\d+)(\s*)(%|\p{Sc}|\p{L}{1,3})?$/u
/** What groups digits by thousands besides a dot or a comma: spaces of any width and apostrophes. */
const GROUPING = /['’\u00A0\u202F\u2009 ]/

interface Written {
  sign: number
  body: string
  /** The currency or unit, and how it stands to the number: «€», «$», «%», «h». */
  before: string
  after: string
  /** The space between them and the number, as written: «12 €», «12€». */
  gapBefore: string
  gapAfter: string
}

function written(text: string): Written | null {
  const match = CELL.exec(text.trim())
  if (!match) return null
  const [, sign1, before = '', gapBefore, sign2, body, gapAfter, after = ''] = match
  if (sign1 && sign2) return null
  const sign = sign1 ?? sign2
  return { sign: sign === '-' || sign === '\u2212' ? -1 : 1, body: body!, before, after, gapBefore: before ? gapBefore! : '', gapAfter: after ? gapAfter! : '' }
}

/**
 * What a cell says of a column's decimal sign, if anything: a comma that is followed by other than
 * three digits («1,5»), or comes after a dot («1.234,5»), can only be one; a sign written more than
 * once («1.234.567») only groups, so the decimals would take the other.
 */
function hint(body: string): DecimalSign | null {
  const dot = body.lastIndexOf('.')
  const comma = body.lastIndexOf(',')
  if (dot >= 0 && comma >= 0) return dot > comma ? '.' : ','
  for (const sign of ['.', ','] as const) {
    const at = body.indexOf(sign)
    if (at < 0) continue
    if (body.indexOf(sign, at + 1) >= 0) return sign === '.' ? ',' : '.'
    const whole = body.slice(0, at).replace(new RegExp(GROUPING, 'g'), '')
    const decimals = body.slice(at + 1)
    if (!/^\d{3}$/.test(decimals) || whole.length === 0 || whole.length > 3 || whole === '0' || GROUPING.test(body.slice(0, at))) return sign
  }
  return null
}

/**
 * The decimal sign of a column: the one its cells can only mean as decimals, or the language's when
 * they don't say or contradict each other. So «1.250» is 1250 among «1.234,5», and 1.25 among «2.5».
 */
export function decimalSignOfColumn(texts: readonly string[], language: DecimalSign): DecimalSign {
  let dot = false
  let comma = false
  for (const text of texts) {
    const found = written(text)
    const sign = found && hint(found.body)
    if (sign === '.') dot = true
    if (sign === ',') comma = true
  }
  return dot === comma ? language : dot ? '.' : ','
}

/** The digits of `body` read with `decimal` as the decimal sign, or null if they don't make a number. */
function read(body: string, decimal: DecimalSign): { value: number; decimals: number } | null {
  const other = decimal === '.' ? ',' : '.'
  const parts = body.split(decimal)
  if (parts.length > 2) return null
  const [whole = '', fraction = ''] = parts
  if (parts.length === 2 && !/^\d+$/.test(fraction)) return null
  const groups = whole.split(new RegExp(`[${other === '.' ? '\\.' : ','}'’\\u00A0\\u202F\\u2009 ]`))
  if (groups.length > 1 && (!/^\d{1,3}$/.test(groups[0]!) || groups.slice(1).some((group) => !/^\d{3}$/.test(group)))) return null
  const digits = groups.join('') || '0'
  if (!/^\d+$/.test(digits)) return null
  return { value: Number(`${digits}.${fraction || '0'}`), decimals: fraction.length }
}

/** What a column's cells add up to, read as numbers. */
export interface ColumnFigures {
  /** Whether every cell that holds something holds a number, all in the same currency or unit. */
  numeric: boolean
  /** The cells that hold something. */
  filled: number
  sum: number
  /** The most decimals any cell writes: the sum shows as many. */
  decimals: number
  /** The currency or the unit the cells write, around the number as the first one writes it. */
  before: string
  after: string
}

/** The figures of a column, from what its cells say, empty ones left out. */
export function figuresOf(texts: readonly string[], language: DecimalSign): ColumnFigures {
  const filled = texts.filter((text) => text.trim() !== '')
  const decimal = decimalSignOfColumn(filled, language)
  const figures: ColumnFigures = { numeric: filled.length > 0, filled: filled.length, sum: 0, decimals: 0, before: '', after: '' }
  /** The one currency or unit of the column, wherever its cells write it. */
  let symbol = ''
  for (const text of filled) {
    const found = written(text)
    const number = found && read(found.body, decimal)
    const own = found ? found.before || found.after : ''
    if (!found || !number || (found.before && found.after) || (own && symbol && own.toLowerCase() !== symbol.toLowerCase())) {
      figures.numeric = false
      break
    }
    if (own && !symbol) {
      symbol = own
      if (found.before) figures.before = found.before + found.gapBefore
      else figures.after = found.gapAfter + found.after
    }
    figures.sum += found.sign * number.value
    figures.decimals = Math.max(figures.decimals, number.decimals)
  }
  return figures
}

/** The calculations a column can show: a sum and an average only of numbers; a count of anything. */
export const modesOf = (figures: Pick<ColumnFigures, 'numeric'>): TotalMode[] => (figures.numeric ? [...TOTAL_MODES] : ['count', 'none'])

/** What a column shows unless another calculation was chosen for it: the sum of its numbers. */
export const defaultModeOf = (figures: Pick<ColumnFigures, 'numeric'>): TotalMode => (figures.numeric ? 'sum' : 'none')

/** The figure a calculation gives, written in `locale`, or null for none. */
export function totalOf(figures: ColumnFigures, mode: TotalMode, locale: string): string | null {
  const format = (value: number, decimals: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: Math.min(decimals, 6) }).format(Object.is(value, -0) ? 0 : value)
  if (mode === 'count') return format(figures.filled, 0)
  if (!figures.numeric || mode === 'none') return null
  const value = mode === 'sum' ? figures.sum : figures.sum / figures.filled
  return `${figures.before}${format(value, mode === 'sum' ? figures.decimals : Math.max(figures.decimals, 2))}${figures.after}`
}

/** A column of a table, as its totals row shows it. */
export interface ColumnTotal {
  /** Its name in the header row, or empty when it has none. */
  header: string
  /** What its choice is remembered by: its name, or its place when it has none. */
  key: string
  figures: ColumnFigures
  /** How its cells are aligned, as the Markdown aligns the whole column. */
  align: 'left' | 'center' | 'right' | null
}

/** The text of a cell, its lines and blocks apart, so no two numbers ever run together. */
const textOf = (cell: PMNode) => cell.textBetween(0, cell.content.size, '\n', '\n')

/** The columns of a table, with what their cells add up to; the header row, if any, left out. */
export function columnsOf(table: PMNode, language: DecimalSign): ColumnTotal[] {
  const map = TableMap.get(table)
  const at = (row: number, col: number) => map.map[row * map.width + col]!
  const header = map.height > 0 && Array.from({ length: map.width }, (_, col) => table.nodeAt(at(0, col))).some((cell) => cell?.type.spec.tableRole === 'header_cell')
  return Array.from({ length: map.width }, (_, col) => {
    const texts: string[] = []
    let align: ColumnTotal['align'] = null
    for (let row = 0; row < map.height; row++) {
      const pos = at(row, col)
      const rect = map.findCell(pos)
      // A merged cell counts once, in the row and the column it starts at.
      if (rect.left !== col || rect.top !== row) continue
      const cell = table.nodeAt(pos)
      if (!cell) continue
      align ??= (cell.attrs.align as ColumnTotal['align']) ?? null
      if (!(header && row === 0)) texts.push(textOf(cell))
    }
    const name = header ? textOf(table.nodeAt(at(0, col))!).replace(/\s+/g, ' ').trim() : ''
    return { header: name, key: name || `#${col + 1}`, figures: figuresOf(texts, language), align }
  })
}
