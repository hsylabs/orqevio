import type { Editor } from '@tiptap/core'
import { type EditorState, NodeSelection, Selection, TextSelection } from '@tiptap/pm/state'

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

/** Where the text after differs from the text before: from `start` to `endBefore` in it, and to `endAfter` in the new one. */
function difference(before: Doc, after: Doc) {
  const start = before.content.findDiffStart(after.content)
  if (start === null) return null
  let { a: endBefore, b: endAfter } = before.content.findDiffEnd(after.content)!
  // A change that repeats what is around it is found twice: its end can't come before its start.
  const overlap = start - Math.min(endBefore, endAfter)
  if (overlap > 0) {
    endBefore += overlap
    endAfter += overlap
  }
  return { start, endBefore, endAfter }
}

/**
 * Replaces the whole text (read again after another tab or an agent saved it) with the cursor, or
 * what was selected, where it was. Otherwise the editor leaves it at the end, and what a dialog
 * opened from the «/» menu writes (a date, a page's link) would go there too.
 * - What changed above or below it moves it exactly, a selected formula or picture included.
 * - When its own line changed, the cursor alone goes back to that line, found by its text, or to
 *   the line now where it was: a selection there would hold other text.
 */
export function replaceKeepingCursor(editor: Editor, replace: () => void) {
  const was = editor.state.doc
  const selection = editor.state.selection
  const headLine = lineAt(was, selection.head)
  replace()
  const { doc } = editor.state
  const changed = difference(was, doc)
  // What is after the change moves with it, what is before it stays; inside it, null. At the very
  // place where something came in, a cursor goes after it, and a selection keeps it outside.
  const after = (pos: number) => (!changed ? pos : pos >= changed.endBefore ? pos - changed.endBefore + changed.endAfter : pos <= changed.start ? pos : null)
  const before = (pos: number) => (!changed ? pos : pos <= changed.start ? pos : pos >= changed.endBefore ? pos - changed.endBefore + changed.endAfter : null)
  const forward = selection.anchor <= selection.head
  const anchor = selection.empty || forward ? after(selection.anchor) : before(selection.anchor)
  const head = selection.empty || !forward ? after(selection.head) : before(selection.head)
  // What was selected changed: only the cursor goes back.
  const touched = changed !== null && !selection.empty && selection.from < changed.endBefore && selection.to > changed.start
  let next: Selection | null = null
  if (head !== null && (touched || anchor === null)) next = selection instanceof TextSelection ? TextSelection.create(doc, head) : null
  else if (anchor !== null && head !== null) {
    if (selection instanceof NodeSelection) {
      if (doc.nodeAt(anchor)?.type === selection.node.type) next = NodeSelection.create(doc, anchor)
    } else if (selection instanceof TextSelection) next = TextSelection.create(doc, anchor, head)
    else next = Selection.near(doc.resolve(head))
  }
  if (!next && headLine) {
    const at = placeNear(doc, headLine)
    if (at !== null) next = TextSelection.create(doc, at)
  }
  if (next) editor.view.dispatch(editor.state.tr.setSelection(next))
}
