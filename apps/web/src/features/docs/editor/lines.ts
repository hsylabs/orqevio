import type { Editor } from '@tiptap/core'
import { type EditorState, NodeSelection, Selection, TextSelection } from '@tiptap/pm/state'

type Doc = EditorState['doc']

/**
 * A line of text, which one it is among the document's, which of those with its text (`nth` of
 * `of`), and a place in it.
 */
export type Line = { text: string; index: number; nth: number; of: number; offset: number }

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
  const text = $pos.parent.textContent
  const all = lines(doc)
  const twins = all.filter((line) => line.node.textContent === text)
  return { text, index: all.findIndex((line) => line.pos === start), nth: twins.findIndex((line) => line.pos === start), of: twins.length, offset: $pos.parentOffset }
}

/**
 * The same line in `doc`, and the place in it; or null. Among lines with its text, the one that was
 * the same of as many; when there are more or fewer now, the nearest to where it was.
 */
export function placeIn(doc: Doc, line: Line) {
  const twins = lines(doc)
    .map((candidate, index) => ({ ...candidate, index }))
    .filter((candidate) => candidate.node.textContent === line.text)
  const found = twins.length === line.of ? twins[line.nth] : twins.reduce<(typeof twins)[number] | undefined>((best, candidate) => (!best || Math.abs(candidate.index - line.index) < Math.abs(best.index - line.index) ? candidate : best), undefined)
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
