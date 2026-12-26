import { LOCALES } from '@orqevio/shared'
import { describe, expect, it } from 'vitest'
import { intlLocale } from '../src/lib/intl-locale'
import { type TableData, columnsIn, dayOf, dayOrderOf, filteredRows, monthsIn, sortedRows } from '../src/features/docs/editor/table-view'
import { decimalSignOfColumn, figuresOf, totalOf } from '../src/features/docs/editor/totals'

const march = (day: number) => ({ year: 2026, month: 3, day })

describe('a date written in a cell', () => {
  it('is read as each language of the app writes it in full', () => {
    for (const locale of LOCALES) {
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

  it('is read with the years of the Buddhist era, as Thai writes them', () => {
    for (const said of ['5 มีนาคม 2569', '5 มี.ค. 2569', 'วันพฤหัสบดีที่ 5 มีนาคม พ.ศ. 2569', '5 มีนาคม พุทธศักราช 2569', '5 มีนาคม 2026', '5 มีนาคม ค.ศ. 2026', 'วันพฤหัสบดีที่ 5 มีนาคม ค.ศ. 2026', '5/3/2569', '5/3/69', '5/3/26', '2569-03-05']) {
      expect(dayOf(said, 'dmy', 2026, true), said).toEqual(march(5))
    }
    // Elsewhere the year is the one written.
    expect(dayOf('5/3/2569', 'dmy', 2026)).toEqual({ year: 2569, month: 3, day: 5 })
  })

  it('is read with the marks and commas of Arabic, and after a two word day in Vietnamese', () => {
    for (const said of ['05\u200f/03\u200f/2026', 'الخميس، 5 مارس 2026', '5 مارس 2026، 10:30', 'Thứ Năm, 5 tháng 3, 2026']) {
      expect(dayOf(said, 'dmy', 2026), said).toEqual(march(5))
    }
  })

  it('is read with a time, a year mark or a short weekday as Korean, Chinese, Polish and Italian write them', () => {
    for (const said of [
      '2026년 3월 5일 오후 3:30',
      '2026년 3월 5일 목요일 오전 9:00',
      '2026. 3. 5. 오후 3:30',
      '26. 3. 5.',
      '26. 3. 5. 오후 3:30',
      '2026年3月5日 下午3:30',
      '2026年3月5日下午3:30',
      '2026年3月5日 星期四 下午3:30',
      '3月5日周四',
      '5 marca 2026 r.',
      '5.03.2026 r.',
      '5 marca 2026 r. o 15:30',
      '5 marca 2026 o 15:30',
      '5 marzo 2026 alle ore 15:30',
    ]) {
      expect(dayOf(said, 'dmy', 2026), said).toEqual(march(5))
    }
    // Month first, as Chinese orders it.
    expect(dayOf('3/5周四', 'mdy', 2026)).toEqual(march(5))
  })

  it('is read with a time as the other languages write it', () => {
    for (const [locale, hour] of ['ar', 'hi', 'id', 'ru', 'sv', 'th', 'tr', 'vi'].flatMap((l) => [[l, 9], [l, 15]] as const)) {
      for (const [dateStyle, timeStyle] of [['long', 'short'], ['medium', 'short'], ['short', 'short'], ['full', 'short']] as const) {
        const said = new Intl.DateTimeFormat(intlLocale(locale), { dateStyle, timeStyle }).format(new Date(2026, 2, 5, hour, 30))
        expect(dayOf(said, 'dmy', 2026, locale === 'th'), `${locale} ${dateStyle}: ${said}`).toEqual(march(5))
      }
    }
  })

  it('is read with the words some languages add to a date', () => {
    for (const said of ['5 марта 2026', '5 мар 2026', '5 марта 2026 года', '5 марта 2026, 15:30', '5 марта 2026 г.', '5 tháng 3 năm 2026', 'ngày 5 tháng 3 năm 2026', 'Ngày 05/03/2026', 'den 5 mars 2026', '5 مارس 2026م']) {
      expect(dayOf(said, 'dmy', 2026), said).toEqual(march(5))
    }
    // A short day name that is also a unit is left as it is: minutes, points, seconds.
    for (const said of ['10/12 min', '5/10 pt', '3/5 seg']) expect(dayOf(said, 'dmy', 2026), said).toBeNull()
  })

  it('is not read from what is not one', () => {
    for (const said of ['', '3', '3,5', '3.5', '3-5', '31/2/2026', '2026', 'marzo', '12 €', '+34 600 123 456', 'Capítulo 3', 'v1.2.3', '5 sillas']) expect(dayOf(said, 'dmy', 2026), said).toBeNull()
  })

  it('is read day first in English words, after a day of the week, with a time zone or hyphens', () => {
    for (const said of ['5 March 2026', '5 March', 'Sept 5, 2026', '5-mar-2026', 'Thu 5/3/2026', 'lun, 5/3/2026', '2026/3/5(木)', '5/3(木)', '2026-03-05T10:30:00Z', '2026-03-05 10:30 UTC', '2026-03-05 10:30+02:00', '5 de marzo de 2026 a las 10:30', '5. März 2026 um 10:30 Uhr', 'Mar 5, 2026']) {
      const month = said.startsWith('Sept') ? 9 : 3
      expect(dayOf(said, 'dmy', 2026), said).toEqual({ year: 2026, month, day: 5 })
    }
  })

  it('reads a short year within the last century, and no version as a date', () => {
    expect(dayOf('15/07/85', 'dmy', 2026)).toEqual({ year: 1985, month: 7, day: 15 })
    expect(dayOf('15/07/30', 'dmy', 2026)).toEqual({ year: 2030, month: 7, day: 15 })
    expect(dayOf('05.03.26', 'dmy', 2026)).toEqual(march(5))
    expect(dayOf('1.2.10', 'dmy', 2026)).toBeNull()
  })

  it('takes the order from a column with times, and month first in English and Japanese', () => {
    expect(dayOrderOf(['25/04/2026 10:00', '03/04/2026 09:00'], 'en')).toBe('dmy')
    expect(dayOrderOf(['Thu 4/25/2026'], 'es')).toBe('mdy')
    expect(dayOrderOf(['3/5'], 'ja')).toBe('mdy')
    expect(dayOrderOf(['3/5'], 'de')).toBe('dmy')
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

  it('searches signs as written, and does not take «テ» for «デ»', () => {
    const table: TableData = { headers: ['A'], align: [null], rows: [['1,500'], ['1.5'], ['デモ'], ['テスト']] }
    expect(filteredRows(table, '1.5', undefined, null)).toEqual([1])
    expect(filteredRows(table, ',', undefined, null)).toEqual([0])
    expect(filteredRows(table, 'テ', undefined, null)).toEqual([3])
  })

  it('reads some rows of a column of numbers with the sign the whole column says', () => {
    const column = ['1,5 kg', '1,125 kg']
    const sign = decimalSignOfColumn(column, ',')
    expect(totalOf(figuresOf([column[1]!], sign, sign), 'sum', 'es')).toBe('1,125 kg')
    const english = ['1.5', '2.125']
    const dot = decimalSignOfColumn(english, '.')
    expect(totalOf(figuresOf([english[1]!], dot, dot), 'sum', 'en')).toBe('2.125')
  })

  it('gathers its rows by month, those without a date at the end', () => {
    expect(monthsIn([0, 1, 2, 3], columns[0]!)).toEqual([
      { month: '2026-02', rows: [1] },
      { month: '2026-03', rows: [0, 3] },
      { month: '', rows: [2] },
    ])
  })
})

describe('numbers grouped as Indians write them', () => {
  it('add up, and no other grouping is taken for them', () => {
    const column = ['1,00,000', '2,50,000', '99,999']
    const sign = decimalSignOfColumn(column, '.')
    expect(totalOf(figuresOf(column, sign, sign), 'sum', 'hi')).toBe('4,49,999')
    expect(figuresOf(['1,00,00', '2'], '.', '.').numeric).toBe(false)
  })
})
