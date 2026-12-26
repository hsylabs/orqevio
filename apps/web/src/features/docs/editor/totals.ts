import { intlLocale } from '../../../lib/intl-locale'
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

const decimalSigns = new Map<string, DecimalSign>()

/** The decimal sign of a language: «1,5» in Spanish, «1.5» in English. */
export function decimalSignOf(locale: string): DecimalSign {
  let sign = decimalSigns.get(locale)
  if (!sign) {
    try {
      sign = new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === 'decimal')?.value === ',' ? ',' : '.'
    } catch {
      sign = '.'
    }
    decimalSigns.set(locale, sign)
  }
  return sign
}

/**
 * The units a number can carry after it, as written in any of the app's languages. Only these: a
 * word after a number is more often a month («3 dic») or the time of day («9 am»), which don't add up.
 */
const UNITS = '%|‰|h|min|s|ms|d|km|m|cm|mm|kg|g|t|l|L|ml|kWh|MWh|GB|MB|kB|TB|zł|원|円|元|kr|TL|руб\\.?|đ|บาท|ر\\.س|د\\.إ|ج\\.م'

/**
 * A number as written in a cell: a sign, a currency before it or after it («$5», «12 €») or a unit
 * after it («50 %», «3 h»), and digits that a space, a dot or a comma groups by thousands. `body` is
 * the digits with their separators, still to be read.
 */
const CELL = new RegExp(
  String.raw`^([-+\u2212])?\s*(\p{Sc}|Rp\.?)?(\s*)([-+\u2212])?(\d(?:[\d.,'’\u00A0\u202F\u2009 ]*\d)?|[.,]\d+)(\s*)(\p{Sc}|${UNITS})?$`,
  'u',
)
/** What groups digits by thousands besides a dot or a comma: spaces of any width and apostrophes. */
const GROUPING = /['’\u00A0\u202F\u2009 ]/
/** A cell that says there is nothing there: «-», «—». */
const NOTHING = /^[-\u2012-\u2015\u2212]+$/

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
  // Not quantities: a postcode or a code with a leading zero («08001»), a phone number («+34 600 123 456»).
  if (/^0\d/.test(body!) || (sign === '+' && GROUPING.test(body!))) return null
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

/** The decimal sign of the numbers of a column, from what their digits say. */
function decimalSignOfBodies(bodies: readonly string[], language: DecimalSign): DecimalSign {
  let dot = false
  let comma = false
  for (const body of bodies) {
    const sign = hint(body)
    if (sign === '.') dot = true
    if (sign === ',') comma = true
  }
  if (dot !== comma) return dot ? '.' : ','
  if (dot) return language
  // None says: each sign written stands before three digits, as thousands do. All with the same one,
  // that one groups, in whatever language the page is read: «1.500» is 1500 for everyone.
  const used = new Set(bodies.flatMap((body) => [...body].filter((char) => char === '.' || char === ',')))
  return used.size === 1 ? (used.has('.') ? ',' : '.') : language
}

/**
 * The decimal sign of a column: the one its cells can only mean as decimals; when none does, the
 * other one of a column that groups thousands with a single sign; else the language's. So «1.250»
 * is 1250 among «1.234,5», and 1.25 among «2.5».
 */
export function decimalSignOfColumn(texts: readonly string[], language: DecimalSign): DecimalSign {
  return decimalSignOfBodies(
    texts.flatMap((text) => written(text)?.body ?? []),
    language,
  )
}

/** The digits of `body` read with `decimal` as the decimal sign, or null if they don't make a number. */
function read(body: string, decimal: DecimalSign): { value: number; decimals: number } | null {
  const other = decimal === '.' ? ',' : '.'
  const parts = body.split(decimal)
  if (parts.length > 2) return null
  const [whole = '', fraction = ''] = parts
  if (parts.length === 2 && !/^\d+$/.test(fraction)) return null
  const groups = whole.split(new RegExp(`[${other === '.' ? '\\.' : ','}'’\\u00A0\\u202F\\u2009 ]`))
  // Indian numbers group by twos before the last three: «1,25,000».
  const lakhs = other === ',' && /^\d{1,2}(?:,\d{2})+,\d{3}$/.test(whole)
  if (!lakhs && groups.length > 1 && (!/^\d{1,3}$/.test(groups[0]!) || groups.slice(1).some((group) => !/^\d{3}$/.test(group)))) return null
  const digits = groups.join('') || '0'
  if (!/^\d+$/.test(digits)) return null
  return { value: Number(`${digits}.${fraction || '0'}`), decimals: fraction.length }
}

/** What a cell holds that is something: a lone dash says there is nothing. */
export const isFilled = (text: string) => text.trim() !== '' && !NOTHING.test(text.trim())

/** The number each cell of a column holds, or null where it holds none; read as figuresOf reads them. */
export function valuesOf(texts: readonly string[], language: DecimalSign): Array<number | null> {
  const cells = texts.map((text) => (isFilled(text) ? written(text) : null))
  const decimal = decimalSignOfBodies(
    cells.flatMap((one) => one?.body ?? []),
    language,
  )
  return cells.map((one) => {
    const number = one && read(one.body, decimal)
    return number ? one.sign * number.value : null
  })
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

/** The figures of a column, from what its cells say; empty ones, or ones with only a dash, left out. */
export function figuresOf(texts: readonly string[], language: DecimalSign, sign?: DecimalSign): ColumnFigures {
  const filled = texts.map((text) => text.trim()).filter(isFilled)
  const figures: ColumnFigures = { numeric: filled.length > 0, filled: filled.length, sum: 0, decimals: 0, before: '', after: '' }
  const found = filled.map(written)
  if (found.some((one) => !one)) return { ...figures, numeric: false }
  // For some rows of a column, `sign` is the one the whole column is read with.
  const decimal =
    sign ??
    decimalSignOfBodies(
      found.map((one) => one!.body),
      language,
    )
  /** The one currency or unit of the column, wherever its cells write it. */
  let symbol = ''
  for (const one of found as Written[]) {
    const number = read(one.body, decimal)
    const own = one.before || one.after
    if (!number || (one.before && one.after) || (own && symbol && own !== symbol)) return { ...figures, numeric: false, sum: 0, decimals: 0, before: '', after: '' }
    if (own && !symbol) {
      symbol = own
      if (one.before) figures.before = one.before + one.gapBefore
      else figures.after = one.gapAfter + one.after
    }
    figures.sum += one.sign * number.value
    figures.decimals = Math.max(figures.decimals, number.decimals)
  }
  return figures
}

/** The calculations a column can show: a sum and an average only of numbers; a count of anything. */
export const modesOf = (figures: Pick<ColumnFigures, 'numeric'>): TotalMode[] => (figures.numeric ? [...TOTAL_MODES] : ['count', 'none'])

/** What a column shows unless another calculation was chosen for it: the sum of its numbers. */
export const defaultModeOf = (figures: Pick<ColumnFigures, 'numeric'>): TotalMode => (figures.numeric ? 'sum' : 'none')

const formats = new Map<string, Intl.NumberFormat>()
/** A number written in `locale`, with up to `decimals` decimals. */
function format(locale: string, value: number, decimals: number) {
  const digits = Math.min(decimals, 6)
  const key = `${locale}:${digits}`
  let formatter = formats.get(key)
  if (!formatter) formats.set(key, (formatter = new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: digits })))
  return formatter.format(Object.is(value, -0) ? 0 : value)
}

/** The figure a calculation gives, written in `locale`, or null for none. */
export function totalOf(figures: ColumnFigures, mode: TotalMode, locale: string): string | null {
  if (mode === 'count') return format(locale, figures.filled, 0)
  if (!figures.numeric || mode === 'none') return null
  const value = mode === 'sum' ? figures.sum : figures.sum / figures.filled
  return `${figures.before}${format(locale, value, mode === 'sum' ? figures.decimals : Math.max(figures.decimals, 2))}${figures.after}`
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
export const textOf = (cell: PMNode) => cell.textBetween(0, cell.content.size, '\n', '\n')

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
