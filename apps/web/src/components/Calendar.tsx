import { DayPicker, type DayPickerProps } from 'react-day-picker'
import { currentLocale } from '../i18n'
import { DATE_LOCALES } from '../lib/date-locales'
import { isRtl } from '../lib/direction'
import '../styles/daypicker.css'

/** The calendar in the app's language and direction, weeks from Monday. */
export function Calendar(props: DayPickerProps) {
  return <DayPicker dir={isRtl() ? 'rtl' : 'ltr'} locale={DATE_LOCALES[currentLocale()]} weekStartsOn={1} className="orq-daypicker" showOutsideDays {...props} />
}
