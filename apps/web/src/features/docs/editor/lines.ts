import type { Editor } from '@tiptap/core'
import { type EditorState, TextSelection } from '@tiptap/pm/state'

type Doc = EditorState['doc']

/** A line of text, which one it is among the document's, and a place in it. */
export type Line = { text: string; index: number; offset: number }

/** The lines of text of `doc`, in order, with where each starts. */
function lines(doc: Doc) {
  const found: Array<{ pos: number; node: Doc }> = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    found.push({ pos, node })
    return false
  })
  return found
}

/** The line `pos` is in, to find it again. */
export function lineAt(doc: Doc, pos: number): Line | null {
  const $pos = doc.resolve(Math.min(pos, doc.content.size))
  if (!$pos.parent.isTextblock) return null
  const start = $pos.before()
  return { text: $pos.parent.textContent, index: lines(doc).findIndex((line) => line.pos === start), offset: $pos.parentOffset }
}

/** The same line in `doc`, the nearest one with the same text, and the place in it; or null. */
export function placeIn(doc: Doc, line: Line) {
  let best: { pos: number; node: Doc; distance: number } | null = null
  lines(doc).forEach((candidate, index) => {
    const distance = Math.abs(index - line.index)
    if (candidate.node.textContent === line.text && (!best || distance < best.distance)) best = { ...candidate, distance }
  })
  const found = best as { pos: number; node: Doc } | null
  return found ? found.pos + 1 + Math.min(line.offset, found.node.content.size) : null
}

/** As `placeIn`; and when no line has that text any more, the line that is now where it was. */
export function placeNear(doc: Doc, line: Line) {
  const same = placeIn(doc, line)
  if (same !== null) return same
  const all = lines(doc)
  const near = all[Math.min(Math.max(line.index, 0), all.length - 1)]
  return near ? near.pos + 1 + Math.min(line.offset, near.node.content.size) : null
}

/**
 * Replaces the whole text (read again after another tab or an agent saved it) with the cursor, or
 * what was selected, where it was: on the same line, found by its text, and at the same place in it.
 * Otherwise the editor leaves it at the end, and what a dialog opened from the «/» menu writes
 * (a date, a page's link) would go there too.
 */
export function replaceKeepingCursor(editor: Editor, replace: () => void) {
  const { anchor, head } = editor.state.selection
  const was = { anchor: lineAt(editor.state.doc, anchor), head: lineAt(editor.state.doc, head) }
  replace()
  const { doc } = editor.state
  const at = (line: Line | null) => (line ? placeNear(doc, line) : null)
  const anchorAt = at(was.anchor)
  if (anchorAt === null) return
  const headAt = at(was.head) ?? anchorAt
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(doc, anchorAt, headAt)).setMeta('addToHistory', false))
}
