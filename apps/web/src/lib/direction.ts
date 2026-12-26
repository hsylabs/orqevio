/** Whether the page is laid out from right to left (Arabic). The language sets it, in i18n. */
export const isRtl = () => document.documentElement.dir === 'rtl'

/** 1 from left to right, -1 from right to left: turns a distance on screen into one along the line. */
export const readingSign = () => (isRtl() ? -1 : 1)
