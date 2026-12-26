import { LOCALES, type Locale } from '@orqevio/shared'
import type { Node as PMNode } from '@tiptap/pm/model'
import { TableMap } from '@tiptap/pm/tables'
import { type DecimalSign, decimalSignOf, figuresOf, isFilled, textOf, valuesOf } from './totals'

/**
 * A table of a page looked at in other ways: sorted, filtered, added up by month or on a calendar.
 * It is read from the table as it is; nothing of this is written back, so the Markdown, what agents
 * and GitHub read, stays the same.
 */

export interface TableData {
  /** The names in the header row; empty ones included. */
  headers: string[]
  /** The text of each cell of the other rows, as shown. */
  rows: string[][]
  align: Array<'left' | 'center' | 'right' | null>
  /** The text of each cell as the totals under the table read it, where it is not the one shown. */
  counted?: string[][]
  /** What the total chosen for each column is remembered by, where it is not its name. */
  keys?: string[]
}

/** The cells the calculations of a table read. */
export const countedOf = (data: TableData) => data.counted ?? data.rows

/** How an inline piece with no text of its own reads in a cell: a formula, an image, what is kept as written. */
function leafText(node: PMNode) {
  if (node.type.name === 'inlineMath') return `$${String(node.attrs.latex ?? '')}$`
  if (node.type.name === 'image') return String(node.attrs.alt ?? '')
  if (node.type.name === 'hardBreak') return '\n'
  const written = String(node.attrs.html ?? node.attrs.markdown ?? '')
  return /^<br\b/i.test(written) ? '\n' : written
}

/** What a table says, cell by cell; a merged cell says it where it starts. */
export function tableData(table: PMNode): TableData {
  const map = TableMap.get(table)
  const cellAt = (row: number, col: number) => {
    const pos = map.map[row * map.width + col]!
    const rect = map.findCell(pos)
    return rect.left === col && rect.top === row ? table.nodeAt(pos) : null
  }
  const header = map.height > 0 && Array.from({ length: map.width }, (_, col) => cellAt(0, col)).some((cell) => cell?.type.spec.tableRole === 'header_cell')
  const line = (row: number, read: (cell: PMNode) => string) => Array.from({ length: map.width }, (_, col) => {
    const cell = cellAt(row, col)
    return cell ? read(cell) : ''
  })
  // Lines stay apart: «1» over «234» is not 1234.
  const shown = (cell: PMNode) =>
    cell
      .textBetween(0, cell.content.size, '\n', leafText)
      .replace(/[^\S\n]+/g, ' ')
      .replace(/ ?\n[\n ]*/g, '\n')
      .trim()
  const body = <T,>(read: (row: number) => T) => Array.from({ length: map.height - (header ? 1 : 0) }, (_, i) => read(i + (header ? 1 : 0)))
  const name = (cell: PMNode) => textOf(cell).replace(/\s+/g, ' ').trim()
  return {
    headers: header ? line(0, (cell) => shown(cell).replace(/\n/g, ' ')) : Array<string>(map.width).fill(''),
    keys: (header ? line(0, name) : Array<string>(map.width).fill('')).map((key, col) => key || `#${col + 1}`),
    rows: body((row) => line(row, shown)),
    counted: body((row) => line(row, textOf)),
    align: Array.from({ length: map.width }, (_, col) => {
      for (let row = 0; row < map.height; row++) {
        const align = cellAt(row, col)?.attrs.align as TableData['align'][number] | undefined
        if (align) return align
      }
      return null
    }),
  }
}

// ── Dates ───────────────────────────────────────────────────────

export interface Day {
  year: number
  month: number // 1–12
  day: number
}

/** Which comes first in «3/4/2026». */
export type DayOrder = 'dmy' | 'mdy'

/** A text as searched: lower case, without Latin accents or double spaces. */
export const folded = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // Back together: in Japanese the mark is part of the letter («テ» is not «デ»).
    .normalize('NFC')
    .toLocaleLowerCase('en')
    // Polish «ł» and Vietnamese «đ», typed without their stroke.
    .replace(/ł/g, 'l')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim()

/** A text as a date is matched: without dots or commas, and «Sept» as the other short names. */
export const plain = (text: string) =>
  folded(text)
    .replace(/[.,،]/g, ' ')
    .replace(/\bsept\b/g, 'sep')
    .replace(/\s+/g, ' ')
    .trim()

interface Template {
  pattern: RegExp
  /** The month, where the pattern writes it as a name; else it is a group of the pattern. */
  month?: number
  /** Written with the years of the Buddhist era, as Thai does. */
  buddhist?: boolean
}

/** «2569» in Thai is 2026: its calendar counts from the Buddha, 543 years before. */
const gregorian = (year: number, buddhist: boolean | undefined) => (buddhist && year >= 2400 ? year - 543 : year)

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

let templates: Template[] | null = null
let weekdays: Set<string> | null = null

/**
 * How each language of the app writes a day, taken from the browser's own formats: «5 de marzo de
 * 2026», «March 5, 2026», «2026年3月5日», «3 dic»…
 */
function dateTemplates() {
  if (templates) return templates
  const found = new Map<string, Template>()
  const styles: Intl.DateTimeFormatOptions[] = [
    { dateStyle: 'long' },
    { dateStyle: 'medium' },
    { day: 'numeric', month: 'long' },
    { day: 'numeric', month: 'short' },
    { day: 'numeric', month: 'short', year: 'numeric' },
  ]
  // British English too: «5 March 2026», day first, which the app's «en» doesn't write.
  for (const locale of [...LOCALES, 'en-GB']) {
    for (const style of styles) {
      const format = new Intl.DateTimeFormat(locale, style)
      for (let month = 0; month < 12; month++) {
        const parts = format.formatToParts(new Date(2001, month, 22))
        // All digits and signs («22.03.2001»): read apart, where the order of day and month is worked out.
        if (parts.every((part) => (part.type === 'literal' ? /^[\s./-]*$/.test(part.value) : /^\d+$/.test(part.value)))) continue
        let source = ''
        let named = true
        for (const part of parts) {
          if (part.type === 'day') source += '(?<d>\\d{1,2})'
          else if (part.type === 'year') source += '(?<y>\\d{4})'
          else if (part.type === 'month' && /^\d+$/.test(part.value)) {
            source += '(?<m>\\d{1,2})'
            named = false
          } else {
            const literal = plain(part.value)
            // Russian's «г.» (year) is left out as often as it is written.
            if (literal === 'г') {
              source += '(?:\\s*г)?'
              continue
            }
            // The spaces around it are part of the literal: kept as optional ones.
            source += literal ? `\\s*${escape(literal).replace(/ /g, '\\s*')}\\s*` : '\\s*'
          }
        }
        const buddhist = format.resolvedOptions().calendar === 'buddhist'
        found.set(`${source}:${named ? month : ''}`, { pattern: new RegExp(`^${source}$`, 'u'), ...(named && { month: month + 1 }), ...(buddhist && { buddhist }) })
      }
    }
  }
  templates = [...found.values()]
  return templates
}

/** The names of the days of the week, to leave out before a date: «jue 5 mar». */
function weekdayNames() {
  if (weekdays) return weekdays
  const names = new Set<string>()
  for (const locale of LOCALES) {
    for (const weekday of ['long', 'short'] as const) {
      const format = new Intl.DateTimeFormat(locale, { weekday })
      for (let day = 1; day <= 7; day++) {
        const name = plain(format.format(new Date(2001, 0, day)))
        names.add(name)
        // Thai links the day of the week to the date with «ที่»: «วันพฤหัสบดีที่ 5 มีนาคม».
        if (locale === 'th') names.add(`${name}${plain('ที่')}`)
      }
    }
  }
  weekdays = names
  return weekdays
}

function valid(year: number, month: number, day: number): Day | null {
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? { year, month, day } : null
}

/** A time after a date: «10:30», «T10:30:00Z», «a las 10:30», «10 h 30», «3:00 pm», «오후 3:30», «下午3:30». */
const TIME = /(?:[\s,،T]+(?:(?:a las?|at|um|à|às|alle(?: ore)?|om|o|в|kl\.?|pukul|เวลา|في|को)\s+)?(?:(?:오전|오후|上午|下午|中午|凌晨|晚上)\s*)?|(?:上午|下午|中午|凌晨|晚上)\s*)\d{1,2}(?::|\s?h\s?)\d{2}(?::\d{2}(?:\.\d+)?)?(?:\s*(?:Z|UTC|GMT|Uhr|น\.|ص|م|[+-]\d{2}:?\d{2}|[ap]\.?\s?m\.?))?(?:\s*बजे)?$/i
/** Indonesian writes the time with a full stop: «pukul 15.30», or after the year and a comma. */
const DOTTED_TIME = /(?:\s+pukul\s+|(?<=\d{2}),\s*)\d{1,2}\.\d{2}(?:\.\d{2})?$/i
/** Vietnamese writes the time first: «lúc 15:30 5 tháng 3». */
const TIME_FIRST = /^(?:lúc\s+)?\d{1,2}:\d{2}(?::\d{2})?\s+(?=\S)/i
/** Year first, also spaced and closed by a full stop, as Korean writes it: «2026. 3. 5.». */
const ISO = /^(\d{4})\s?([-/.])\s?(\d{1,2})\s?\2\s?(\d{1,2})\.?$/
const NUMERIC = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})$/
/** Korean's short date, year first, with a full stop after each part: «26. 3. 5.». */
const KOREAN_SHORT = /^(\d{2})\.\s(\d{1,2})\.\s(\d{1,2})\.$/
/** A day and a month without a year, only with a slash: «3.5» is a number and «3-5» a range. */
const NO_YEAR = /^(\d{1,2})\/(\d{1,2})$/

function named(text: string, thisYear: number): Day | null {
  // «5-mar-2026» as «5 mar 2026».
  // Thai may name the era before the year, Buddhist or common: «พ.ศ. 2569», «ค.ศ. 2026».
  const spaced = text.replace(/(\d)-(?=\p{L})/gu, '$1 ').replace(/(\p{L}\.?)-(?=\d)/gu, '$1 ').replace(/\s(?:พ\.ศ\.|พุทธศักราช|ค\.ศ\.|คริสต์ศักราช)(?=\s*\d)/u, '')
  const said = plain(spaced).replace(/(\d)(?:er|º|°|ª|st|nd|rd|th)(?![\p{L}])/gu, '$1')
  for (const { pattern, month, buddhist } of dateTemplates()) {
    const groups = pattern.exec(said)?.groups
    if (groups) {
      const day = valid(groups.y ? gregorian(Number(groups.y), buddhist) : thisYear, month ?? Number(groups.m), Number(groups.d))
      if (day) return day
    }
  }
  return null
}

/** «26» is this century unless that is more than twenty years ahead: «85» is 1985. */
const fullYear = (two: number, thisYear: number) => (two > (thisYear % 100) + 20 ? 1900 : 2000) + two

/** The year of a numeric date. In Thai «69» is 2569, around this year, while «26» is still 2026. */
function yearOf(written: string, thisYear: number, buddhist: boolean) {
  if (written.length !== 2) return gregorian(Number(written), buddhist)
  const two = Number(written)
  const inEra = (thisYear + 543) % 100
  return buddhist && Math.abs(two - inEra) <= 20 ? thisYear - inEra + two : fullYear(two, thisYear)
}

function read(said: string, order: DayOrder, thisYear: number, buddhist: boolean): Day | null {
  const iso = ISO.exec(said)
  if (iso) return valid(gregorian(Number(iso[1]), buddhist), Number(iso[3]), Number(iso[4]))
  const korean = KOREAN_SHORT.exec(said)
  if (korean) return valid(fullYear(Number(korean[1]), thisYear), Number(korean[2]), Number(korean[3]))
  const full = NUMERIC.exec(said)
  const short = full ? null : NO_YEAR.exec(said)
  if (full || short) {
    const [first, second] = full ? [full[1]!, full[3]!] : [short![1]!, short![2]!]
    const written = full?.[4]
    // With dots and a short year, only in full («05.03.26»): «1.2.10» is a version.
    if (full?.[2] === '.' && written!.length === 2 && (first.length !== 2 || second.length !== 2)) return null
    const year = written === undefined ? thisYear : yearOf(written, thisYear, buddhist)
    const [day, month] = order === 'dmy' ? [first, second] : [second, first]
    return valid(year, Number(month), Number(day))
  }
  return named(said, thisYear)
}

/** Short names of days that after a number are read as units: «10/12 min», «5/10 pt», «3/5 seg». */
const UNIT_WORDS = new Set(['min', 'pt', 'seg'])

/** A date without the day of the week written before or after it: «jueves, 5 de marzo», «3/5(木)». */
function withoutWeekday(said: string) {
  const bracketless = said.replace(/\s*[(（][^)）\d]*[)）]$/u, '')
  if (bracketless !== said) return bracketless
  const names = weekdayNames()
  // The longest name at the start: «Thứ Năm», not «Thu», which «Thứ» alone folds to.
  let rest: string | null = null
  for (const gap of said.matchAll(/[\s,،]+/g)) {
    const head = plain(said.slice(0, gap.index))
    if (names.has(head)) rest = said.slice(gap.index + gap[0].length)
    if (head.split(' ').length > 2) break
  }
  if (rest !== null) return rest
  const last = /[\s,،]+([\p{L}\p{M}.-]+)$/u.exec(said)
  if (last && names.has(plain(last[1]!)) && !UNIT_WORDS.has(plain(last[1]!))) return said.slice(0, last.index)
  // Japanese writes it after the date, with nothing between: «2026年3月5日木曜日».
  // Chinese short names have two characters: «3/5周四».
  const joined = [...names].sort((a, b) => b.length - a.length).find((name) => (name.length > 2 || /^\p{Script=Han}{2}$/u.test(name)) && said.endsWith(name))
  return joined ? said.slice(0, -joined.length) : said
}

/** A cell as a date is looked for in it: without the time, the word for «year» some languages add, or the marks of direction Arabic writes. */
const dateText = (text: string) =>
  text
    .replace(/[\u061c\u200e\u200f]/g, '')
    .trim()
    .replace(/(\d{4})(?:\s?r\.?|\s?года|\s?م)(?=$|[\s,،])/u, '$1')
    // «ngày 5 tháng 3 năm 2026», «den 5 mars 2026».
    .replace(/^(?:ngày|den)\s+(?=\d)/iu, '')
    .replace(/(tháng\s+\d{1,2})\s+năm\s+(?=\d{4})/iu, '$1, ')
    .replace(TIME, '')
    .replace(DOTTED_TIME, '')
    .replace(TIME_FIRST, '')

/** The day a cell says, or null. One without a year is this year's; `buddhist` reads «5/3/2569» as Thai does. */
export function dayOf(text: string, order: DayOrder, thisYear: number, buddhist = false): Day | null {
  const said = dateText(text)
  if (!said || said.length > 48 || !/\d/.test(said)) return null
  const whole = read(said, order, thisYear, buddhist)
  if (whole) return whole
  const bare = withoutWeekday(said)
  return bare === said ? null : read(bare, order, thisYear, buddhist)
}

/** Whether a language writes the month before the day: «3/5» is in March for English and Japanese. */
function monthFirst(locale: string) {
  const parts = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric' }).formatToParts(new Date(2001, 2, 22))
  return parts.find((part) => part.type === 'month' || part.type === 'day')?.type === 'month'
}

/** The order of day and month of a column's numeric dates: what one of them can only mean, else the language's. */
export function dayOrderOf(texts: readonly string[], locale: Locale): DayOrder {
  for (const text of texts) {
    const said = withoutWeekday(dateText(text))
    const full = NUMERIC.exec(said)
    const pair = full ? [full[1], full[3]] : NO_YEAR.exec(said)?.slice(1)
    if (!pair) continue
    const [first, second] = pair.map(Number) as [number, number]
    if (first > 12 && second <= 12) return 'dmy'
    if (second > 12 && first <= 12) return 'mdy'
  }
  return monthFirst(locale) ? 'mdy' : 'dmy'
}

// ── Columns ─────────────────────────────────────────────────────

export type ColumnKind = 'date' | 'number' | 'text'

export interface Column {
  kind: ColumnKind
  /** The value each row sorts by in this column: a time, a number or its text; null when empty. */
  values: Array<number | string | null>
  /** For a column of dates: the day of each row. */
  days: Array<Day | null>
}

/**
 * What each column holds: dates when most of its filled cells are one (a «pending» among them is
 * a row without a date), numbers as its total reads them, else text.
 */
export function columnsIn(data: TableData, locale: Locale, now = new Date()): Column[] {
  const decimal: DecimalSign = decimalSignOf(locale)
  return data.headers.map((_, col) => {
    const texts = data.rows.map((row) => row[col]!)
    const filled = texts.filter(isFilled)
    const order = dayOrderOf(filled, locale)
    const days = texts.map((text) => (isFilled(text) ? dayOf(text, order, now.getFullYear(), locale === 'th') : null))
    if (filled.length > 0 && days.filter(Boolean).length * 3 >= filled.length * 2) {
      return { kind: 'date', days, values: days.map((day) => (day ? Date.UTC(day.year, day.month - 1, day.day) : null)) }
    }
    const none = data.rows.map(() => null)
    const counted = countedOf(data).map((row) => row[col]!)
    if (figuresOf(counted, decimal).numeric) return { kind: 'number', days: none, values: valuesOf(counted, decimal) }
    return { kind: 'text', days: none, values: texts.map((text) => (isFilled(text) ? text : null)) }
  })
}

// ── Sorting, filtering and months ───────────────────────────────

export type Sort = { column: number; descending: boolean } | null

/** The rows, by their place in the table, in the order asked for; empty cells last either way. */
export function sortedRows(rows: readonly number[], columns: readonly Column[], sort: Sort, locale: string): number[] {
  const column = sort && columns[sort.column]
  if (!column) return [...rows]
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' })
  const way = sort.descending ? -1 : 1
  return [...rows].sort((a, b) => {
    const x = column.values[a] ?? null
    const y = column.values[b] ?? null
    if (x === null || y === null) return x === y ? a - b : x === null ? 1 : -1
    const by = typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y))
    return by * way || a - b
  })
}

/** «2026-03», or '' for a row without a date. */
export const monthKey = (day: Day | null | undefined) => (day ? `${day.year}-${String(day.month).padStart(2, '0')}` : '')

/** The rows that hold the text searched for in some cell and, when a month is chosen, fall in it. */
export function filteredRows(data: TableData, query: string, date: Column | undefined, month: string | null): number[] {
  const sought = folded(query)
  return data.rows
    .map((_, i) => i)
    .filter((i) => month === null || !date || monthKey(date.days[i]) === month)
    .filter((i) => !sought || data.rows[i]!.some((cell) => folded(cell).includes(sought)))
}

/** The months with rows, the earliest first and those without a date at the end. */
export function monthsIn(rows: readonly number[], date: Column): Array<{ month: string; rows: number[] }> {
  const months = new Map<string, number[]>()
  for (const i of rows) {
    const key = monthKey(date.days[i])
    const found = months.get(key)
    if (found) found.push(i)
    else months.set(key, [i])
  }
  return [...months]
    .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))
    .map(([month, rows]) => ({ month, rows }))
}
