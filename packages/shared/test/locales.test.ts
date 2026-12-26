import { describe, expect, it } from 'vitest'
import { DEFAULT_COLUMNS, LOCALES, LOCALE_NAMES, defaultWorkspaceName, isLocale, matchLocale } from '../src/locales'

describe('locales', () => {
  it('matches browser language tags to the closest available language', () => {
    expect(matchLocale(['es-ES', 'en'], LOCALES)).toBe('es')
    expect(matchLocale(['pt-BR'], LOCALES)).toBe('pt')
    expect(matchLocale(['da-DK', 'ja-JP'], LOCALES)).toBe('ja')
    expect(matchLocale(['da'], LOCALES)).toBeNull()
    expect(matchLocale(['ar-EG'], LOCALES)).toBe('ar')
    expect(matchLocale(['in-ID'], LOCALES)).toBe('id')
    expect(matchLocale(['fr-CA'], ['en', 'es'])).toBeNull()
  })

  it('tells the two ways of writing Chinese apart, by script or else by region', () => {
    for (const tag of ['zh', 'zh-CN', 'zh-SG', 'zh-Hans', 'zh-Hans-HK', 'ZH_cn']) expect(matchLocale([tag], LOCALES), tag).toBe('zh-Hans')
    for (const tag of ['zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant', 'zh-Hant-CN', 'ZH_tw']) expect(matchLocale([tag], LOCALES), tag).toBe('zh-Hant')
    expect(matchLocale(['ko-KR'], LOCALES)).toBe('ko')
    expect(matchLocale(['pl'], LOCALES)).toBe('pl')
  })

  it('recognises only the languages Orqevio speaks', () => {
    expect(LOCALES.every(isLocale)).toBe(true)
    expect([isLocale('xx'), isLocale('es-ES'), isLocale(undefined)]).toEqual([false, false, false])
  })

  it('names what it creates in every language', () => {
    for (const locale of LOCALES) {
      expect(LOCALE_NAMES[locale]).toBeTruthy()
      expect(DEFAULT_COLUMNS[locale]).toHaveLength(3)
      expect(defaultWorkspaceName(locale, 'Ana')).toContain('Ana')
    }
    expect(defaultWorkspaceName('es', 'Ana')).toBe('Espacio de Ana')
    expect([defaultWorkspaceName('sv', 'Anna'), defaultWorkspaceName('sv', 'Lars'), defaultWorkspaceName('sv', 'Max')]).toEqual(['Annas arbetsyta', 'Lars arbetsyta', 'Max arbetsyta'])
    expect([defaultWorkspaceName('fr', 'Anne'), defaultWorkspaceName('fr', 'Élise'), defaultWorkspaceName('fr', 'Marc')]).toEqual(['Espace d’Anne', 'Espace d’Élise', 'Espace de Marc'])
  })
})
