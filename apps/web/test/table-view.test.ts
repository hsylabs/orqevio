import { describe, expect, it } from 'vitest'
import { type TableData, columnsIn, dayOf, dayOrderOf, filteredRows, monthsIn, sortedRows } from '../src/features/docs/editor/table-view'

const march = (day: number) => ({ year: 2026, month: 3, day })

describe('a date written in a cell', () => {
  it('is read as each language of the app writes it in full', () => {
    for (const locale of ['en', 'es', 'fr', 'pt', 'it', 'de', 'nl', 'ja']) {
      for (const day of [1, 5, 28]) {
        for (const style of ['long', 'medium', 'full'] as const) {
          const said = new Intl.DateTimeFormat(locale, { dateStyle: style }).format(new Date(2026, 2, day))
          // Numbers only («05.03.2026»): the order is worked out from the column.
          expect(dayOf(said, locale === 'en' ? 'mdy' : 'dmy', 2000), `${locale} ${style}: ${said}`).toEqual(march(day))
        }
      }
    }
  })

  it('is read short, numeric, with a time, or without a year, which is this one', () => {
    for (const said of ['2026-03-05', '2026/3/5', '5/3/2026', '05.03.2026', '5-3-26', '5 mar 2026', '5 de marzo', '5 mar', 'jue 5 mar', 'jueves, 5 de marzo de 2026', '1er mars', '5/3', '5 de marzo de 2026, 10:30', '2026-03-05 09:15', 'March 5th, 2026', '3月5日']) {
      const day = said.startsWith('1er') ? 1 : 5
      expect(dayOf(said, 'dmy', 2026), said).toEqual(march(day))
    }
  })

  it('is not read from what is not one', () => {
    for (const said of ['', '3', '3,5', '3.5', '3-5', '31/2/2026', '2026', 'marzo', '12 €', '+34 600 123 456', 'Capítulo 3', 'v1.2.3', '5 sillas']) expect(dayOf(said, 'dmy', 2026), said).toBeNull()
  })

  it('takes the order of day and month from the column, else from the language', () => {
    expect(dayOrderOf(['3/4/2026', '25/4/2026'], 'en')).toBe('dmy')
    expect(dayOrderOf(['4/25/2026'], 'es')).toBe('mdy')
    expect(dayOrderOf(['3/4/2026'], 'es')).toBe('dmy')
    expect(dayOrderOf(['3/4/2026'], 'en')).toBe('mdy')
  })
})

const data: TableData = {
  headers: ['Fecha', 'Persona', 'Horas'],
  align: [null, null, 'right'],
  rows: [
    ['5 de marzo de 2026', 'Ana', '2'],
    ['28 de febrero de 2026', 'Álvaro', '1,5'],
    ['', 'Zoe', ''],
    ['1 de marzo de 2026', 'ana', '10'],
  ],
}
const now = new Date(2026, 5, 1)

describe('a table looked at in other ways', () => {
  const columns = columnsIn(data, 'es', now)

  it('knows its columns of dates, numbers and text', () => {
    expect(columns.map((c) => c.kind)).toEqual(['date', 'text', 'number'])
  })

  it('keeps a column of dates that has some other value, and reads that row as without a date', () => {
    const table = (dates: string[]): TableData => ({ headers: ['Fecha'], align: [null], rows: dates.map((date) => [date]) })
    const [mostly] = columnsIn(table(['1/3/2026', '2/3/2026', 'pendiente']), 'es', now)
    expect(mostly!.kind).toBe('date')
    expect(mostly!.values[2]).toBeNull()
    expect(columnsIn(table(['1/3/2026', 'pendiente', 'por ver']), 'es', now)[0]!.kind).toBe('text')
  })

  it('sorts by any of them, with empty cells last either way', () => {
    const all = [0, 1, 2, 3]
    expect(sortedRows(all, columns, { column: 0, descending: false }, 'es')).toEqual([1, 3, 0, 2])
    expect(sortedRows(all, columns, { column: 0, descending: true }, 'es')).toEqual([0, 3, 1, 2])
    expect(sortedRows(all, columns, { column: 2, descending: false }, 'es')).toEqual([1, 0, 3, 2])
    // By name, capitals and accents aside; the same name stays in the table's order.
    expect(sortedRows(all, columns, { column: 1, descending: false }, 'es')).toEqual([1, 0, 3, 2])
    expect(sortedRows(all, columns, null, 'es')).toEqual(all)
  })

  it('filters by text, accents aside, and by month', () => {
    expect(filteredRows(data, 'alvaro', columns[0], null)).toEqual([1])
    expect(filteredRows(data, '', columns[0], '2026-03')).toEqual([0, 3])
    expect(filteredRows(data, 'ana', columns[0], '2026-03')).toEqual([0, 3])
    expect(filteredRows(data, '', columns[0], '')).toEqual([2])
  })

  it('gathers its rows by month, those without a date at the end', () => {
    expect(monthsIn([0, 1, 2, 3], columns[0]!)).toEqual([
      { month: '2026-02', rows: [1] },
      { month: '2026-03', rows: [0, 3] },
      { month: '', rows: [2] },
    ])
  })
})
