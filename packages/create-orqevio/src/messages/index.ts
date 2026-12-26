import { de } from './de'
import { ar } from './ar'
import { en } from './en'
import { es } from './es'
import { fr } from './fr'
import { hi } from './hi'
import { id } from './id'
import { it } from './it'
import { ja } from './ja'
import { ko } from './ko'
import { nl } from './nl'
import { pl } from './pl'
import { pt } from './pt'
import { ru } from './ru'
import { sv } from './sv'
import { th } from './th'
import { tr } from './tr'
import type { Messages } from './types'
import { vi } from './vi'
import { zhHans } from './zh-hans'
import { zhHant } from './zh-hant'

export type { Action, Messages } from './types'

/** The languages of Orqevio (LOCALES in @orqevio/shared), English first. */
export const LANGUAGES = ['en', 'es', 'fr', 'pt', 'it', 'de', 'nl', 'pl', 'sv', 'ru', 'tr', 'id', 'vi', 'ar', 'hi', 'th', 'ja', 'ko', 'zh-Hans', 'zh-Hant'] as const
export type Language = (typeof LANGUAGES)[number]

export const CATALOGS: Record<Language, Messages> = { en, es, fr, pt, it, de, nl, pl, sv, ru, tr, id, vi, ar, hi, th, ja, ko, 'zh-Hans': zhHans, 'zh-Hant': zhHant }

/**
 * The language of a tag or a locale name, such as «es_ES.UTF-8» or «zh-tw»; null if none covers it.
 * Chinese is told apart by its script or, without one, its region (as matchLocale does in the app).
 */
export function languageOf(tag: string): Language | null {
  const [base, ...rest] = tag.trim().toLowerCase().split(/[.@]/)[0]!.split(/[-_]/)
  const traditional = rest.includes('hant') || (!rest.includes('hans') && rest.some((part) => ['tw', 'hk', 'mo'].includes(part)))
  // «in» is the old code of Indonesian, which Java still uses.
  const wanted = base === 'zh' ? (traditional ? 'zh-hant' : 'zh-hans') : base === 'in' ? 'id' : base
  return LANGUAGES.find((language) => language.toLowerCase() === wanted) ?? null
}

/**
 * The language of the terminal: LANGUAGE (a list), LC_ALL, LC_MESSAGES or LANG, as
 * gettext reads them, then the system locale; English when none is available.
 */
export function detectLanguage(env: Record<string, string | undefined> = process.env, systemLocale = Intl.DateTimeFormat().resolvedOptions().locale): Language {
  const candidates = [...(env.LANGUAGE ?? '').split(':'), env.LC_ALL, env.LC_MESSAGES, env.LANG, systemLocale]
  // A locale's script can follow «@»: «zh_CN@hant» is rare enough to be read as its region says.
  for (const candidate of candidates) {
    const language = candidate ? languageOf(candidate) : null
    if (language) return language
  }
  return 'en'
}
