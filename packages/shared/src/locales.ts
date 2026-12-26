/**
 * The languages Orqevio speaks. English is the default and the reference every
 * translation is checked against.
 */
export const LOCALES = ['en', 'es', 'fr', 'pt', 'it', 'de', 'nl', 'pl', 'sv', 'ru', 'tr', 'id', 'vi', 'ar', 'hi', 'th', 'ja', 'ko', 'zh-Hans', 'zh-Hant'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'en'

/** Each language's own name, as a language picker shows it. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  es: 'Español',
  fr: 'Français',
  pt: 'Português',
  it: 'Italiano',
  de: 'Deutsch',
  nl: 'Nederlands',
  pl: 'Polski',
  sv: 'Svenska',
  ru: 'Русский',
  tr: 'Türkçe',
  id: 'Bahasa Indonesia',
  vi: 'Tiếng Việt',
  ar: 'العربية',
  hi: 'हिन्दी',
  th: 'ไทย',
  ja: '日本語',
  ko: '한국어',
  'zh-Hans': '简体中文',
  'zh-Hant': '繁體中文',
}

export const isLocale = (value: unknown): value is Locale => typeof value === 'string' && (LOCALES as readonly string[]).includes(value)

/** The first of `tags` (BCP 47, in order of preference) that `available` covers; null if none does. */
export function matchLocale<T extends string>(tags: readonly string[], available: readonly T[]): T | null {
  for (const tag of tags) {
    const [base, ...rest] = tag.trim().toLowerCase().split(/[-_]/)
    // «in» is the old code of Indonesian, which some browsers still send.
    const wanted = base === 'zh' ? chinese(rest) : base === 'in' ? 'id' : base
    const found = available.find((locale) => locale.toLowerCase() === wanted)
    if (found) return found
  }
  return null
}

/** Chinese is written two ways, and a tag says which by its script or, without one, by its region. */
function chinese(parts: readonly string[]) {
  if (parts.includes('hant')) return 'zh-hant'
  if (parts.includes('hans')) return 'zh-hans'
  return parts.some((part) => part === 'tw' || part === 'hk' || part === 'mo') ? 'zh-hant' : 'zh-hans'
}

/** What Orqevio creates on someone's behalf, in their language. */
export const DEFAULT_COLUMNS: Record<Locale, readonly string[]> = {
  en: ['To do', 'In progress', 'Done'],
  es: ['Por hacer', 'En curso', 'Hecho'],
  fr: ['À faire', 'En cours', 'Terminé'],
  pt: ['A fazer', 'Em andamento', 'Concluído'],
  it: ['Da fare', 'In corso', 'Fatto'],
  de: ['Offen', 'In Arbeit', 'Erledigt'],
  nl: ['Te doen', 'Bezig', 'Klaar'],
  ja: ['未着手', '進行中', '完了'],
  pl: ['Do zrobienia', 'W toku', 'Gotowe'],
  sv: ['Att göra', 'Pågår', 'Klart'],
  ru: ['К выполнению', 'В работе', 'Готово'],
  tr: ['Yapılacak', 'Devam ediyor', 'Tamamlandı'],
  id: ['Akan dikerjakan', 'Sedang dikerjakan', 'Selesai'],
  vi: ['Cần làm', 'Đang làm', 'Hoàn thành'],
  ar: ['للتنفيذ', 'قيد التنفيذ', 'منجزة'],
  hi: ['करना है', 'जारी है', 'पूरा हुआ'],
  th: ['ต้องทำ', 'กำลังทำ', 'เสร็จแล้ว'],
  ko: ['할 일', '진행 중', '완료'],
  'zh-Hans': ['待办', '进行中', '已完成'],
  'zh-Hant': ['待辦', '進行中', '已完成'],
}

const WORKSPACE_NAMES: Record<Locale, string> = {
  en: '{name}’s workspace',
  es: 'Espacio de {name}',
  fr: 'Espace de {name}',
  pt: 'Espaço de {name}',
  it: 'Spazio di {name}',
  de: 'Arbeitsbereich von {name}',
  nl: 'Werkruimte van {name}',
  ja: '{name}のワークスペース',
  // Polish would decline the name after «przestrzeń», so it stands apart.
  pl: 'Przestrzeń robocza: {name}',
  sv: '{name}s arbetsyta',
  // Russian and Turkish would decline the name, so it stands apart.
  ru: 'Рабочее пространство: {name}',
  tr: 'Çalışma alanı: {name}',
  id: 'Ruang kerja {name}',
  vi: 'Không gian làm việc của {name}',
  ar: 'مساحة عمل {name}',
  hi: '{name} का वर्कस्पेस',
  th: 'พื้นที่ทำงานของ {name}',
  ko: '{name}의 워크스페이스',
  'zh-Hans': '{name}的工作区',
  'zh-Hant': '{name}的工作區',
}

/** The first workspace of a copy, named after its owner's first name. */
export function defaultWorkspaceName(locale: Locale, firstName: string) {
  // French elides "de" before a vowel: "Espace d’Anne". Names starting with h vary, so they keep "de".
  // Swedish adds no genitive "s" after s, x or z: "Lars arbetsyta".
  const template =
    locale === 'fr' && /^[aeiouyàâäæéèêëîïôöœùûü]/i.test(firstName)
      ? 'Espace d’{name}'
      : locale === 'sv' && /[sxz]$/i.test(firstName)
        ? '{name} arbetsyta'
        : WORKSPACE_NAMES[locale]
  return template.replace('{name}', firstName)
}

/**
 * At most `max` UTF-16 code units (what `.length` and the schemas count), cut between characters as
 * people see them: never inside an emoji or between a letter and its accent.
 */
export function clip(text: string, max: number) {
  if (text.length <= max) return text
  let out = ''
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)) {
    if (out.length + segment.length > max) break
    out += segment
  }
  return out
}
