import { DayPicker, type DayPickerProps } from 'react-day-picker'
import { DayPicker as BuddhistDayPicker } from 'react-day-picker/buddhist'
import { currentLocale } from '../i18n'
import { DATE_LOCALES } from '../lib/date-locales'
import { isRtl } from '../lib/direction'
import '../styles/daypicker.css'

/**
 * The calendar in the app's language and direction, weeks from Monday. Thai counts its years from the
 * Buddha (2026 is 2569), as its written dates do; the digits stay as in the rest of the app.
 */
export function Calendar(props: DayPickerProps) {
  const locale = currentLocale()
  const Picker = (locale === 'th' ? BuddhistDayPicker : DayPicker) as typeof DayPicker
  return <Picker dir={isRtl() ? 'rtl' : 'ltr'} locale={DATE_LOCALES[locale]} numerals="latn" weekStartsOn={1} className="orq-daypicker" showOutsideDays {...props} />
}
