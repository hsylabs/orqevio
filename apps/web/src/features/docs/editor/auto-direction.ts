import { Extension } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { isRtl } from '../../../lib/direction'

export type Direction = 'ltr' | 'rtl'

/** Letters of the scripts written from right to left. */
const RTL_LETTER = /[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u

/** The direction a text is written in, as its first letter says; null when it has none. */
export function textDirection(text: string): Direction | null {
  const letter = /\p{L}/u.exec(text)?.[0]
  return letter === undefined ? null : RTL_LETTER.test(letter) ? 'rtl' : 'ltr'
}

/** Blocks that only hold others, and go the way of what holds them: a table keeps its columns in order, a list its bullets on one side. */
const STRUCTURE = new Set(['table', 'tableRow', 'listItem', 'taskItem'])

/**
 * `dir` for the blocks written the other way from what surrounds them: an Arabic paragraph, list or
 * quote in an app read from left to right, or an English one in Arabic. None in a page written one
 * way, the way of the app.
 */
export function directionsIn(doc: ProseMirrorNode, base: Direction) {
  const decorations: Decoration[] = []
  const visit = (parent: ProseMirrorNode, start: number, inherited: Direction) => {
    parent.forEach((node, offset) => {
      // Code is always written from left to right, and atoms (images, formulas) hold no text of their own.
      if (!node.isBlock || node.isAtom || node.type.spec.code) return
      const position = start + offset
      const direction = (STRUCTURE.has(node.type.name) ? null : textDirection(node.textContent)) ?? inherited
      if (direction !== inherited) decorations.push(Decoration.node(position, position + node.nodeSize, { dir: direction }))
      if (!node.isTextblock) visit(node, position + 1, direction)
    })
  }
  visit(doc, 0, base)
  return decorations
}

/** The elements that hold the blocks of a text shown as HTML. */
const BLOCK_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'BLOCKQUOTE', 'DIV', 'TD', 'TH', 'DETAILS', 'SUMMARY'])

/** The same as `directionsIn`, for a text written out as HTML and never edited (a comment, a page to print). */
export function setDirections(parent: Element, inherited: Direction) {
  for (const element of parent.children) {
    if (element.tagName === 'PRE') continue
    const direction = (BLOCK_TAGS.has(element.tagName) ? textDirection(element.textContent ?? '') : null) ?? inherited
    if (direction !== inherited) element.setAttribute('dir', direction)
    setDirections(element, direction)
  }
}

/** Each block of a text in its own direction. Only what is shown changes: the document and its Markdown stay as they are. */
export const AutoDirection = Extension.create({
  name: 'autoDirection',
  addProseMirrorPlugins() {
    let shown: { doc: ProseMirrorNode; base: Direction; set: DecorationSet } | null = null
    return [
      new Plugin({
        key: new PluginKey('autoDirection'),
        props: {
          decorations: ({ doc }) => {
            const base = isRtl() ? 'rtl' : 'ltr'
            if (shown?.doc !== doc || shown.base !== base) shown = { doc, base, set: DecorationSet.create(doc, directionsIn(doc, base)) }
            return shown.set
          },
        },
      }),
    ]
  },
})
