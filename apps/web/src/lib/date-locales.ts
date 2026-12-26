import type { Locale } from '@orqevio/shared'
import { type DayPickerLocale, ar, de, enUS, es, fr, hi, id, it, ja, ko, nl, pl, ptBR, ru, sv, th, tr, vi, zhCN, zhTW } from 'react-day-picker/locale'

/**
 * A calendar in the language the app is showing: its month and weekday names, and what a screen
 * reader says of its days and buttons.
 */
export const DATE_LOCALES: Record<Locale, DayPickerLocale> = { en: enUS, es, fr, pt: ptBR, it, de, nl, pl, sv, ru, tr, id, vi, ar, hi, th, ja, ko, 'zh-Hans': zhCN, 'zh-Hant': zhTW }
