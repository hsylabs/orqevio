/**
 * The locale `Intl` writes dates and numbers with. Arabic with the digits of the rest of the app
 * (some browsers would use Arabic-Indic ones), and Thai with the Gregorian calendar, so that a date
 * reads the same to someone using another language, and to agents.
 */
export const intlLocale = (locale: string) => (locale === 'ar' ? 'ar-u-nu-latn' : locale === 'th' ? 'th-u-ca-gregory' : locale)
