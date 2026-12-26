// @vitest-environment jsdom
import { Editor } from '@tiptap/core'
import { afterEach, describe, expect, it } from 'vitest'
import type { DecorationSet } from '@tiptap/pm/view'
import { AutoDirection, directionsIn, setDirections, textDirection } from '../src/features/docs/editor/auto-direction'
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

describe('numbers without letters, right to left', () => {
  it('read from left to right, and stay where the text is', () => {
    expect(directions('مرحبا\n\n+34 600 123 456\n\n10 - 20\n\n12:30', 'rtl')).toEqual(['paragraph:ltr', 'paragraph:ltr'])
    editor!.destroy()
    expect(directions('+34 600 123 456\n\n10 - 20', 'ltr')).toEqual([])
    const page = new DOMParser().parseFromString('<p>+34 600 123 456</p>', 'text/html')
    setDirections(page.body, 'rtl')
    expect(page.querySelector('p')!.outerHTML).toBe('<p class="orq-numbers" dir="ltr">+34 600 123 456</p>')
  })
})

describe('the directions while a text is written', () => {
  it('are the same as worked out from scratch after every change', () => {
    editor = new Editor({ extensions: [...documentExtensions(), AutoDirection], content: `${MIXED}\n\nLast line.\n\nAnother one.\n\nAnd one more.`, contentType: 'markdown' })
    const shown = () => {
      const set = editor!.view.someProp('decorations', (decorations) => decorations.call(null as never, editor!.state)) as DecorationSet
      return set
        .find()
        .map((deco) => `${deco.from}-${deco.to}:${(deco as unknown as { type: { attrs: { dir: string } } }).type.attrs.dir}`)
        .sort()
    }
    const fromScratch = () =>
      directionsIn(editor!.state.doc, 'ltr')
        .map((deco) => `${deco.from}-${deco.to}:${(deco as unknown as { type: { attrs: { dir: string } } }).type.attrs.dir}`)
        .sort()
    expect(shown()).toEqual(fromScratch())
    // Typing at the start of the first block turns it round; joining and deleting blocks move the rest.
    editor.commands.insertContentAt(1, 'سلام ')
    expect(shown()).toEqual(fromScratch())
    editor.commands.insertContentAt(editor.state.doc.content.size - 1, ' نص')
    expect(shown()).toEqual(fromScratch())
    const first = editor.state.doc.child(0).nodeSize
    editor.commands.deleteRange({ from: 0, to: first })
    expect(shown()).toEqual(fromScratch())
    editor.commands.insertContentAt(0, { type: 'paragraph', content: [{ type: 'text', text: 'جديد' }] })
    expect(shown()).toEqual(fromScratch())
    editor.commands.deleteRange({ from: 2, to: editor.state.doc.child(0).nodeSize + 3 })
    expect(shown()).toEqual(fromScratch())
  })
})
