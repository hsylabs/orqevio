/** Whether the page is laid out from right to left (Arabic). The language sets it, in i18n. */
export const isRtl = () => document.documentElement.dir === 'rtl'

/** 1 from left to right, -1 from right to left: turns a distance on screen into one along the line. */
export const readingSign = () => (isRtl() ? -1 : 1)

/** A distance from the left of the screen, as one from where lines start. */
export const readingX = (x: number) => x * readingSign()

/**
 * A box on screen as it is read: from right to left it is mirrored, so that its `left` is always
 * where a line starts. What is measured this way is placed with `inset-inline-start`.
 */
export const reading = (box: DOMRect) => (isRtl() ? new DOMRect(-box.right, box.top, box.width, box.height) : box)

/** Where the screen starts for a line, in the same measure. */
export const readingViewStart = () => (isRtl() ? -document.documentElement.clientWidth : 0)
