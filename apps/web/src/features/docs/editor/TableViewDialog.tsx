import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { Segmented } from '../../../components/ui/Segmented'
import { currentLocale } from '../../../i18n'
import { cn } from '../../../lib/cn'
import { choicesOf } from './table-totals'
import { type Column, type Sort, type TableData, columnsIn, filteredRows, monthKey, monthsIn, sortedRows } from './table-view'
import { decimalSignOf, defaultModeOf, figuresOf, modesOf, totalOf } from './totals'

type Tab = 'rows' | 'months' | 'calendar'

const capitalized = (text: string, locale: string) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1)
/** «Marzo de 2026», from «2026-03». */
const monthName = (month: string, locale: string) => capitalized(new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1)), locale)

/**
 * A table of the page sorted, filtered, added up by month or on a calendar. Only what is seen
 * changes: nothing is written to the page.
 */
export function TableViewDialog({ data, scope, onClose }: { data: TableData; scope: string; onClose: () => void }) {
  const { t } = useTranslation('docs')
  const locale = currentLocale()
  const columns = columnsIn(data, locale)
  const dates = columns.flatMap((column, i) => (column.kind === 'date' ? [i] : []))
  const [tab, setTab] = useState<Tab>('rows')
  const [query, setQuery] = useState('')
  const [month, setMonth] = useState<string | null>(null)
  const [dateColumn, setDateColumn] = useState(dates[0] ?? -1)
  const [sort, setSort] = useState<Sort>(null)
  const date = columns[dateColumn]

  const names = data.headers.map((header, i) => header || t('editor.table.totals.column', { n: i + 1 }))
  const numbers = columns.flatMap((column, i) => (column.kind === 'number' ? [i] : []))
  const title = columns.findIndex((column) => column.kind === 'text')
  const choices = choicesOf(scope)
  const decimal = decimalSignOf(locale)

  /** The total of a column over some rows, calculated as chosen under the table. */
  function total(col: number, rows: number[]) {
    const all = figuresOf(data.rows.map((row) => row[col]!), decimal)
    const chosen = choices[data.headers[col] || `#${col + 1}`]
    const mode = chosen && modesOf(all).includes(chosen) ? chosen : defaultModeOf(all)
    const figures = figuresOf(rows.map((i) => data.rows[i]![col]!), decimal)
    // With nothing in these rows: no figure, rather than a zero without its unit.
    if (figures.filled === 0) return null
    const value = totalOf(figures, mode, locale)
    return value === null ? null : { mode, value }
  }

  // The month chosen narrows the rows and the calendar; the totals by month always show them all.
  const matching = filteredRows(data, query, date, null)
  const rows = filteredRows(data, query, date, month)
  const months = date ? monthsIn(filteredRows(data, '', date, null), date).map((m) => m.month) : []

  const tabs: Array<{ value: Tab; label: string }> = [
    { value: 'rows', label: t('editor.table.view.rows') },
    { value: 'months', label: t('editor.table.view.months') },
    { value: 'calendar', label: t('editor.table.view.calendar') },
  ]

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={t('editor.table.view.title')} description={t('editor.table.view.description')} width="max-w-[960px]">
      <div className="flex flex-wrap items-center gap-2 pb-3">
        {date && <Segmented size="sm" label={t('editor.table.view.as')} value={tab} onChange={setTab} options={tabs} />}
        <label className="relative min-w-[160px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-3" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('editor.table.view.search')} aria-label={t('editor.table.view.search')} className="field h-8 w-full pl-8 text-[13px]" />
        </label>
        {date && dates.length > 1 && (
          <select value={dateColumn} onChange={(e) => (setDateColumn(Number(e.target.value)), setMonth(null))} aria-label={t('editor.table.view.dateColumn')} className="field h-8 w-auto max-w-[180px] text-[13px]">
            {dates.map((i) => (
              <option key={i} value={i}>
                {names[i]}
              </option>
            ))}
          </select>
        )}
        {date && tab === 'rows' && (
          <select value={month ?? 'all'} onChange={(e) => setMonth(e.target.value === 'all' ? null : e.target.value)} aria-label={t('editor.table.view.month')} className="field h-8 w-auto max-w-full text-[13px]">
            <option value="all">{t('editor.table.view.allMonths')}</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {m ? monthName(m, locale) : t('editor.table.view.noDate')}
              </option>
            ))}
          </select>
        )}
      </div>

      {tab === 'rows' && (
        <>
          <div className="overflow-x-auto rounded-[12px] border border-line bg-surface">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-line bg-sunken">
                  {names.map((name, i) => (
                    <th key={i} aria-sort={sort?.column === i ? (sort.descending ? 'descending' : 'ascending') : 'none'} className="p-0 text-left font-semibold" style={{ textAlign: data.align[i] ?? undefined }}>
                      <button
                        type="button"
                        // Ascending, descending, and back to the table's own order.
                        onClick={() => setSort(sort?.column !== i ? { column: i, descending: false } : sort.descending ? null : { column: i, descending: true })}
                        title={t('editor.table.view.sortBy', { column: name })}
                        className="inline-flex items-center gap-1 px-3 py-2 whitespace-nowrap hover:text-accent"
                      >
                        {name}
                        {sort?.column === i ? sort.descending ? <ArrowDown className="size-3.5" /> : <ArrowUp className="size-3.5" /> : <span className="size-3.5" />}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedRows(rows, columns, sort, locale).map((i) => (
                  <tr key={i} className="border-b border-line last:border-0">
                    {data.rows[i]!.map((cell, col) => (
                      <td key={col} className="px-3 py-1.5 align-top" style={{ textAlign: data.align[col] ?? undefined }}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {rows.length > 0 && numbers.some((col) => total(col, rows)) && (
                <tfoot>
                  <tr className="border-t border-line bg-sunken">
                    {columns.map((column, col) => {
                      const shown = column.kind === 'number' ? total(col, rows) : null
                      return (
                        <td key={col} className="px-3 py-2 whitespace-nowrap" style={{ textAlign: data.align[col] ?? undefined }}>
                          {shown && (
                            <>
                              <span className="text-[11.5px] text-ink-3">{t(`editor.table.totals.${shown.mode}`)}</span> <strong>{shown.value}</strong>
                            </>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          {rows.length === 0 && <p className="py-4 text-center text-[13px] text-ink-3">{t('editor.table.view.empty')}</p>}
          <p role="status" className="pt-2 text-[12px] text-ink-3">
            {t('editor.table.view.shown', { shown: rows.length, count: data.rows.length })}
          </p>
        </>
      )}

      {tab === 'months' && date && (
        <div className="overflow-x-auto rounded-[12px] border border-line bg-surface">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-line bg-sunken text-left">
                <th className="px-3 py-2 font-semibold">{t('editor.table.view.month')}</th>
                <th className="px-3 py-2 text-right font-semibold">{t('editor.table.view.rows')}</th>
                {numbers.map((col) => (
                  <th key={col} className="px-3 py-2 text-right font-semibold whitespace-nowrap">
                    {names[col]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {monthsIn(matching, date).map(({ month: key, rows: inMonth }) => (
                <tr key={key} className="border-b border-line last:border-0">
                  <th scope="row" className="px-3 py-1.5 text-left font-medium whitespace-nowrap">
                    <button type="button" onClick={() => (setMonth(key), setTab('rows'))} className="text-accent hover:underline">
                      {key ? monthName(key, locale) : t('editor.table.view.noDate')}
                    </button>
                  </th>
                  <td className="px-3 py-1.5 text-right">{inMonth.length}</td>
                  {numbers.map((col) => (
                    <td key={col} className="px-3 py-1.5 text-right whitespace-nowrap">
                      {total(col, inMonth)?.value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {matching.length === 0 && <p className="py-4 text-center text-[13px] text-ink-3">{t('editor.table.view.empty')}</p>}
        </div>
      )}

      {tab === 'calendar' && date && (
        <Calendar
          // Another column of dates starts at its own month.
          key={dateColumn}
          date={date}
          rows={matching}
          label={(i) => data.rows[i]![title >= 0 ? title : dateColumn]!}
          detail={(i) => data.rows[i]!.flatMap((cell, col) => (col === dateColumn || !cell ? [] : [`${names[col]}: ${cell}`])).join(' · ')}
        />
      )}
    </Dialog>
  )
}

/** A month at a time, the rows on their days; a day pressed lists its rows below. Weeks start on Monday, as in the app. */
function Calendar({ date, rows, label, detail }: { date: Column; rows: number[]; label: (row: number) => string; detail: (row: number) => string }) {
  const { t } = useTranslation('docs')
  const locale = currentLocale()
  const dated = rows.filter((i) => date.days[i])
  // This month if it has rows, else the latest one that does.
  const [chosen, setChosen] = useState<string | null>(null)
  const now = new Date()
  const current = monthKey({ year: now.getFullYear(), month: now.getMonth() + 1, day: 1 })
  const months = dated.map((i) => monthKey(date.days[i])).sort()
  const month = chosen ?? (months.includes(current) ? current : (months.at(-1) ?? current))
  const [picked, setPicked] = useState<number | null>(null)

  const year = Number(month.slice(0, 4))
  const index = Number(month.slice(5)) - 1
  const lead = (new Date(year, index, 1).getDay() + 6) % 7
  const length = new Date(year, index + 1, 0).getDate()
  const byDay = new Map<number, number[]>()
  for (const i of dated) {
    if (monthKey(date.days[i]) !== month) continue
    const day = date.days[i]!.day
    byDay.set(day, [...(byDay.get(day) ?? []), i])
  }
  const step = (by: number) => {
    const next = new Date(year, index + by, 1)
    setChosen(monthKey({ year: next.getFullYear(), month: next.getMonth() + 1, day: 1 }))
    setPicked(null)
  }
  const dayText = (day: number) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(new Date(year, index, day))
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' })

  return (
    <div>
      <div className="flex items-center justify-between pb-2">
        <Button variant="ghost" size="sm" iconOnly icon={<ChevronLeft />} aria-label={t('editor.table.view.previousMonth')} onClick={() => step(-1)} />
        <h3 aria-live="polite" className="text-[14px] font-semibold">
          {monthName(month, locale)}
        </h3>
        <Button variant="ghost" size="sm" iconOnly icon={<ChevronRight />} aria-label={t('editor.table.view.nextMonth')} onClick={() => step(1)} />
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-[12px] border border-line bg-line">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} aria-hidden="true" className="bg-sunken py-1 text-center text-[11px] text-ink-3">
            {weekday.format(new Date(2001, 0, i + 1))}
          </div>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <div key={`lead-${i}`} className="bg-surface" />
        ))}
        {Array.from({ length }, (_, i) => i + 1).map((day) => {
          const found = byDay.get(day) ?? []
          return (
            <button
              key={day}
              type="button"
              disabled={found.length === 0}
              aria-pressed={picked === day}
              aria-label={found.length ? t('editor.table.view.day', { day: dayText(day), count: found.length }) : dayText(day)}
              onClick={() => setPicked(picked === day ? null : day)}
              className={cn('flex min-h-[52px] min-w-0 flex-col items-stretch gap-0.5 bg-surface p-1 text-left sm:min-h-[72px]', found.length > 0 && 'hover:bg-hover', picked === day && 'bg-accent-soft')}
            >
              <span className={cn('text-[11.5px]', found.length ? 'font-semibold text-ink' : 'text-ink-3')}>{day}</span>
              {/* On a phone there is no room for names: how many, and the list below on a press. */}
              {found.length > 0 && <span className="mt-auto self-center rounded-full bg-accent px-1.5 text-[11px] font-semibold text-accent-ink sm:hidden">{found.length}</span>}
              {found.slice(0, 2).map((row) => (
                <span key={row} className="hidden truncate rounded-[5px] bg-accent-soft px-1 text-[11.5px] sm:block">
                  {label(row)}
                </span>
              ))}
              {found.length > 2 && <span className="hidden text-[11px] text-ink-3 sm:block">+{found.length - 2}</span>}
            </button>
          )
        })}
      </div>
      {picked !== null && byDay.has(picked) && (
        <ul aria-label={dayText(picked)} className="mt-3 flex flex-col gap-1.5">
          {byDay.get(picked)!.map((row) => (
            <li key={row} className="rounded-[10px] bg-sunken px-3 py-2 text-[13px]">
              {detail(row)}
            </li>
          ))}
        </ul>
      )}
      {dated.length === 0 && <p className="py-3 text-center text-[13px] text-ink-3">{t('editor.table.view.empty')}</p>}
    </div>
  )
}
