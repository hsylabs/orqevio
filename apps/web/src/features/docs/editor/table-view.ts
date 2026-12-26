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
  /** The text of each cell of the other rows. */
  rows: string[][]
  align: Array<'left' | 'center' | 'right' | null>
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
  const line = (row: number) => Array.from({ length: map.width }, (_, col) => {
    const cell = cellAt(row, col)
    return cell ? textOf(cell).replace(/\s+/g, ' ').trim() : ''
  })
  return {
    headers: header ? line(0) : Array<string>(map.width).fill(''),
    rows: Array.from({ length: map.height - (header ? 1 : 0) }, (_, i) => line(i + (header ? 1 : 0))),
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

/** A text as compared: lower case, without Latin accents, dots, commas or double spaces. */
export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('en')
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

interface Template {
  pattern: RegExp
  /** The month, where the pattern writes it as a name; else it is a group of the pattern. */
  month?: number
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

let templates: Template[] | null = null
let weekdays: string[] | null = null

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
  for (const locale of LOCALES) {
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
            // The spaces around it are part of the literal: kept as optional ones.
            source += literal ? `\\s*${escape(literal).replace(/ /g, '\\s*')}\\s*` : '\\s*'
          }
        }
        found.set(`${source}:${named ? month : ''}`, { pattern: new RegExp(`^${source}$`, 'u'), ...(named && { month: month + 1 }) })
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
      for (let day = 1; day <= 7; day++) names.add(plain(format.format(new Date(2001, 0, day))))
    }
  }
  weekdays = [...names].sort((a, b) => b.length - a.length)
  return weekdays
}

function valid(year: number, month: number, day: number): Day | null {
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? { year, month, day } : null
}

const TIME = /(?:[\s,T]+)\d{1,2}(?::|\s?h\s?)\d{2}(?::\d{2})?(?:\s*[ap]\.?\s?m\.?)?$/i
const ISO = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/
const NUMERIC = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})$/
/** A day and a month without a year, only with a slash: «3.5» is a number and «3-5» a range. */
const NO_YEAR = /^(\d{1,2})\/(\d{1,2})$/

function named(text: string, thisYear: number): Day | null {
  const said = plain(text).replace(/(\d)(?:er|º|°|ª|st|nd|rd|th)(?![\p{L}])/gu, '$1')
  for (const { pattern, month } of dateTemplates()) {
    const groups = pattern.exec(said)?.groups
    if (groups) {
      const day = valid(groups.y ? Number(groups.y) : thisYear, month ?? Number(groups.m), Number(groups.d))
      if (day) return day
    }
  }
  return null
}

/** The day a cell says, or null. One without a year is this year's. */
export function dayOf(text: string, order: DayOrder, thisYear: number): Day | null {
  const said = text.trim().replace(TIME, '')
  if (!said || said.length > 48 || !/\d/.test(said)) return null
  const iso = ISO.exec(said)
  if (iso) return valid(Number(iso[1]), Number(iso[3]), Number(iso[4]))
  const numeric = NUMERIC.exec(said) ?? NO_YEAR.exec(said)
  if (numeric) {
    const [first, second] = numeric.length === 3 ? [numeric[1], numeric[2]] : [numeric[1], numeric[3]]
    const written = numeric.length === 3 ? undefined : numeric[4]
    const year = written === undefined ? thisYear : written.length === 2 ? 2000 + Number(written) : Number(written)
    const [day, month] = order === 'dmy' ? [first, second] : [second, first]
    return valid(year, Number(month), Number(day))
  }
  const whole = named(said, thisYear)
  if (whole) return whole
  // With the day of the week before or after it: «jueves, 5 de marzo», «2026年3月5日(木)».
  const bare = plain(said).replace(/\s*[(（][^)）]*[)）]$/u, '')
  const names = weekdayNames()
  const before = names.find((name) => bare.startsWith(`${name} `))
  if (before) return named(bare.slice(before.length), thisYear)
  // Japanese writes it after the date, with nothing between: «2026年3月5日木曜日».
  const after = names.find((name) => name.length > 2 && bare.endsWith(name))
  if (after) return named(bare.slice(0, -after.length), thisYear)
  return bare === plain(said) ? null : named(bare, thisYear)
}

/** The order of day and month of a column's numeric dates: what one of them can only mean, else the language's. */
export function dayOrderOf(texts: readonly string[], locale: Locale): DayOrder {
  for (const text of texts) {
    const match = NUMERIC.exec(text.trim()) ?? NO_YEAR.exec(text.trim())
    if (!match) continue
    const first = Number(match[1])
    const second = Number(match.length === 3 ? match[2] : match[3])
    if (first > 12 && second <= 12) return 'dmy'
    if (second > 12 && first <= 12) return 'mdy'
  }
  return locale === 'en' ? 'mdy' : 'dmy'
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
    const days = texts.map((text) => (isFilled(text) ? dayOf(text, order, now.getFullYear()) : null))
    if (filled.length > 0 && days.filter(Boolean).length * 3 >= filled.length * 2) {
      return { kind: 'date', days, values: days.map((day) => (day ? Date.UTC(day.year, day.month - 1, day.day) : null)) }
    }
    const none = data.rows.map(() => null)
    if (figuresOf(texts, decimal).numeric) return { kind: 'number', days: none, values: valuesOf(texts, decimal) }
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
  const sought = plain(query)
  return data.rows
    .map((_, i) => i)
    .filter((i) => month === null || !date || monthKey(date.days[i]) === month)
    .filter((i) => !sought || data.rows[i]!.some((cell) => plain(cell).includes(sought)))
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
