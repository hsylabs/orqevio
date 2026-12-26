import { Extension } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { Plugin, PluginKey, type Transaction } from '@tiptap/pm/state'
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

/**
 * Numbers apart from each other and no letters: a phone number, a range. Right to left they would
 * be shown in the wrong order («456 123 600 34+»).
 */
const numbersApart = (text: string) => !/\p{L}/u.test(text) && /[0-9][^0-9]*\s[^0-9]*[0-9]|^\s*\+\s?[0-9]/.test(text)

/** Kept at the side of the text around it, though read from left to right (editor.css). */
const NUMBERS_CLASS = 'orq-numbers'

/** Blocks that only hold others, and go the way of what holds them, so that a table keeps its columns in order. */
const STRUCTURE = new Set(['table', 'tableRow'])
const CELLS = new Set(['tableCell', 'tableHeader'])

/**
 * `dir` for the blocks written the other way from what surrounds them: an Arabic paragraph, list or
 * quote in an app read from left to right, or an English one in Arabic. None in a page written one
 * way, the way of the app. `from` and `to` keep to the top-level blocks between them.
 */
export function directionsIn(doc: ProseMirrorNode, base: Direction, from = 0, to = doc.content.size) {
  const decorations: Decoration[] = []
  const visit = (node: ProseMirrorNode, position: number, inherited: Direction) => {
    // Code is always written from left to right, and atoms (images, formulas) hold no text of their own.
    if (!node.isBlock || node.isAtom || node.type.spec.code) return
    let direction = (STRUCTURE.has(node.type.name) ? null : textDirection(node.textContent)) ?? inherited
    const numbers = inherited === 'rtl' && (node.isTextblock || CELLS.has(node.type.name)) && numbersApart(node.textContent)
    if (numbers) direction = 'ltr'
    if (direction !== inherited) decorations.push(Decoration.node(position, position + node.nodeSize, numbers ? { dir: direction, class: NUMBERS_CLASS } : { dir: direction }))
    if (!node.isTextblock) node.forEach((child, offset) => visit(child, position + 1 + offset, direction))
  }
  doc.forEach((node, offset) => {
    if (offset < to && offset + node.nodeSize > from) visit(node, offset, base)
  })
  return decorations
}

/** The elements that hold the blocks of a text shown as HTML. */
const BLOCK_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'DIV', 'TD', 'TH', 'DETAILS', 'SUMMARY'])
const NUMBER_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TD', 'TH', 'SUMMARY'])

/** The same as `directionsIn`, for a text written out as HTML and never edited (a comment, a page to print). */
export function setDirections(parent: Element, inherited: Direction) {
  for (const element of parent.children) {
    if (element.tagName === 'PRE') continue
    const text = element.textContent ?? ''
    let direction = (BLOCK_TAGS.has(element.tagName) ? textDirection(text) : null) ?? inherited
    if (inherited === 'rtl' && NUMBER_TAGS.has(element.tagName) && numbersApart(text)) {
      direction = 'ltr'
      element.classList.add(NUMBERS_CLASS)
    }
    if (direction !== inherited) element.setAttribute('dir', direction)
    setDirections(element, direction)
  }
}

interface Shown {
  base: Direction
  set: DecorationSet
}

const appDirection = (): Direction => (isRtl() ? 'rtl' : 'ltr')
const all = (doc: ProseMirrorNode, base: Direction): Shown => ({ base, set: DecorationSet.create(doc, directionsIn(doc, base)) })

/**
 * After a change, only the top-level blocks it touched are worked out again: going through them all
 * on every key is felt in a long document written the other way from the app.
 */
function updated(shown: Shown, tr: Transaction): Shown {
  const doc = tr.doc
  let from = doc.content.size
  let to = 0
  tr.mapping.maps.forEach((map, index) => {
    const after = tr.mapping.slice(index + 1)
    map.forEach((_oldStart, _oldEnd, start, end) => {
      from = Math.min(from, after.map(start, -1))
      to = Math.max(to, after.map(end, 1))
    })
  })
  const set = shown.set.map(tr.mapping, doc)
  if (from > to) return { base: shown.base, set }
  const $from = doc.resolve(from)
  const $to = doc.resolve(to)
  if ($from.depth) from = $from.before(1)
  if ($to.depth) to = $to.after(1)
  // Most of the document at once (a version restored, another one's changes): all of it is quicker.
  if (to - from > doc.content.size / 2) return all(doc, shown.base)
  const old = set.find(from, to).filter((deco) => deco.from >= from && deco.to <= to)
  return { base: shown.base, set: set.remove(old).add(doc, directionsIn(doc, shown.base, from, to)) }
}

/** Each block of a text in its own direction. Only what is shown changes: the document and its Markdown stay as they are. */
export const AutoDirection = Extension.create({
  name: 'autoDirection',
  addProseMirrorPlugins() {
    const key = new PluginKey<Shown>('autoDirection')
    // Drawn after a change of language, until the next change of the document.
    let relaid: { doc: ProseMirrorNode; shown: Shown } | null = null
    return [
      new Plugin<Shown>({
        key,
        state: {
          init: (_config, state) => all(state.doc, appDirection()),
          apply: (tr, shown) => (shown.base !== appDirection() ? all(tr.doc, appDirection()) : tr.docChanged ? updated(shown, tr) : shown),
        },
        props: {
          decorations: (state) => {
            const shown = key.getState(state)!
            const base = appDirection()
            if (shown.base === base) return shown.set
            if (relaid?.doc !== state.doc || relaid.shown.base !== base) relaid = { doc: state.doc, shown: all(state.doc, base) }
            return relaid.shown.set
          },
        },
      }),
    ]
  },
})
