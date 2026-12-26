import i18n from 'i18next'
import { onSessionEnded } from './api'

/**
 * Japanese and Chinese have no spaces: a title breaks between phrases, never inside a word
 * ("ござい|ます"). Chromium tells Japanese phrases apart itself (`word-break: auto-phrase`); elsewhere,
 * and for Chinese everywhere, BudouX does, with the models Chromium's is based on. This is the part
 * of it the app starts with: it loads BudouX as soon as the app is in one of these languages and the
 * browser can't tell its phrases apart, so the first page doesn't wait for it. The titles themselves
 * are split in components/Phrases.tsx.
 */
export const nativePhrases = typeof CSS !== 'undefined' && CSS.supports('word-break', 'auto-phrase')

/** The languages of the app whose titles break between phrases. */
export type PhrasedLanguage = 'ja' | 'zh-Hans' | 'zh-Hant'
export const phrasedLanguage = (language: string | undefined): PhrasedLanguage | null => (language === 'ja' || language === 'zh-Hans' || language === 'zh-Hant' ? language : null)

/** Whether the browser tells the phrases of a language apart itself: Chromium, only Japanese ones. */
export const toldByBrowser = (language: PhrasedLanguage) => language === 'ja' && nativePhrases

export type Parse = (text: string) => string[]
let parsers: Record<PhrasedLanguage, Parse> | null = null
let loading: Promise<void> | null = null
const waiting = new Set<() => void>()

/** BudouX's parser for a language, once it is there. */
export const phraseParser = (language: PhrasedLanguage = 'ja') => parsers?.[language] ?? null

/** Runs `done` when BudouX is there. */
export function onPhraseParser(done: () => void) {
  waiting.add(done)
  return () => {
    waiting.delete(done)
  }
}

export function loadPhrases(language: PhrasedLanguage = 'ja') {
  if (toldByBrowser(language) || parsers) return
  loading ??= import('budoux')
    .then(({ Parser, jaModel, zhHansModel, zhHantModel }) => {
      const parser = (model: typeof jaModel): Parse => {
        const loaded = new Parser(model)
        return (text) => loaded.parse(text)
      }
      parsers = { ja: parser(jaModel), 'zh-Hans': parser(zhHansModel), 'zh-Hant': parser(zhHantModel) }
      for (const done of waiting) done()
    })
    // Without it, titles break as the browser breaks them; a later title tries again.
    .catch(() => {
      loading = null
    })
}

/** From the start, and whenever the app turns to one of these languages. */
export function followLanguageForPhrases() {
  const load = (language: string | undefined) => {
    const phrased = phrasedLanguage(language)
    if (phrased) loadPhrases(phrased)
  }
  load(i18n.resolvedLanguage)
  i18n.on('languageChanged', load)
}

/** The phrases of the titles shown lately, so each is split once: the last 2000. */
const cache = new Map<string, string[]>()
const CACHED = 2000

export const cachedPhrases = (text: string) => cache.get(text)

export function rememberPhrases(text: string, phrases: string[]) {
  if (cache.size >= CACHED) cache.delete(cache.keys().next().value!)
  cache.set(text, phrases)
  return phrases
}

/** Forgets the titles shown: what the person signed in saw goes with their session. */
export function clearPhrases() {
  cache.clear()
}
onSessionEnded(clearPhrases)
