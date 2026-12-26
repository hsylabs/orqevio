// @vitest-environment jsdom
import { Editor } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vitest'
import { directionsIn, textDirection } from '../src/features/docs/editor/auto-direction'
import { documentExtensions } from '../src/features/docs/editor/markdown'
import { markdownToHtml } from '../src/features/docs/editor/markdown-html'

let editor: Editor | null = null
afterEach(() => editor?.destroy())

const MIXED = ['An English paragraph.', '', 'فقرة عربية، مع Orqevio.', '', '- مهمة أولى', '- second task', '', '> اقتباس', '', '| A | ب |', '|---|---|', '| 1 | نص |', '', '```', 'كود', '```'].join('\n')

/** The blocks of a document that take a direction of their own, as `type:dir`. */
function directions(markdown: string, base: 'ltr' | 'rtl') {
  editor = new Editor({ extensions: documentExtensions(), content: markdown, contentType: 'markdown' })
  const doc = editor.state.doc
  return directionsIn(doc, base).map((deco) => `${doc.nodeAt(deco.from)!.type.name}:${(deco as unknown as { type: { attrs: { dir: string } } }).type.attrs.dir}`)
}

describe('the direction of each block of a text', () => {
  it('is that of its first letter; none without letters', () => {
    expect(textDirection('123 مرحبا hello')).toBe('rtl')
    expect(textDirection('“Hello” مرحبا')).toBe('ltr')
    expect(textDirection('שלום')).toBe('rtl')
    expect(textDirection('12/3 — …')).toBeNull()
  })

  it('is set only where a block goes the other way from the app', () => {
    const inEnglish = directions(MIXED, 'ltr')
    // The Arabic paragraph, the list (its English item goes its own way, bullet and all), the quote and
    // the Arabic cells. What is inside them goes their way, with nothing added.
    expect(inEnglish).toEqual(['paragraph:rtl', 'bulletList:rtl', 'listItem:ltr', 'blockquote:rtl', 'tableHeader:rtl', 'tableCell:rtl'])
    expect(inEnglish).not.toContain('table:rtl')
    editor!.destroy()
    expect(directions('Only English here.\n\n- one\n- two', 'ltr')).toEqual([])
  })

  it('is set the same on a text shown as HTML', () => {
    const page = new DOMParser().parseFromString(markdownToHtml(MIXED), 'text/html')
    const rtl = [...page.querySelectorAll('[dir="rtl"]')].map((element) => element.tagName)
    expect(rtl).toEqual(expect.arrayContaining(['P', 'UL', 'BLOCKQUOTE', 'TH', 'TD']))
    expect(page.querySelector('li[dir="ltr"]')!.textContent).toContain('second task')
    expect(page.querySelector('table')!.getAttribute('dir')).toBeNull()
    expect(page.querySelector('pre')!.closest('[dir="rtl"]')).toBeNull()
    expect(page.querySelector('p')!.getAttribute('dir')).toBeNull()
  })
})
