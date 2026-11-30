// @vitest-environment jsdom
import { Editor } from '@tiptap/core'
import { undoDepth } from '@tiptap/pm/history'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import i18next from 'i18next'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import docs from '../src/i18n/locales/es/docs.json'
import { replaceKeepingCursor } from '../src/features/docs/editor/lines'
import { documentExtensions } from '../src/features/docs/editor/markdown'

// A page or a card read again whole, after another tab or an agent saved it: the cursor, or what
// was selected, stays on its line and at its place in it, not at the end of the text.
const editors: Editor[] = []
afterEach(() => editors.splice(0).forEach((e) => e.destroy()))
beforeAll(() => i18next.init({ lng: 'es', resources: { es: { docs } }, ns: ['docs'] }))

function open(content: string) {
  const editor = new Editor({ extensions: documentExtensions(), content, contentType: 'markdown' })
  editors.push(editor)
  return editor
}

/** Where `text` starts in the editor, plus `offset`. */
function at(editor: Editor, text: string, offset = 0) {
  let found = -1
  editor.state.doc.descendants((node, pos) => {
    if (found === -1 && node.isText && node.text!.includes(text)) found = pos + node.text!.indexOf(text) + offset
    return found === -1
  })
  if (found === -1) throw new Error(`${text} not found`)
  return found
}

function put(editor: Editor, anchor: number, head = anchor) {
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, anchor, head)))
}

/** The text around the cursor: what is before and after it in its line. */
function around(editor: Editor) {
  const { $head } = editor.state.selection
  const line = $head.parent.textContent
  return [line.slice(0, $head.parentOffset), line.slice($head.parentOffset)]
}

const reload = (editor: Editor, markdown: string) =>
  replaceKeepingCursor(editor, () => editor.commands.setContent(markdown, { contentType: 'markdown', emitUpdate: false }))

describe('a text read again whole', () => {
  it('keeps the cursor on its line when a paragraph comes in above it', () => {
    const editor = open('Uno\n\nDos tres\n\nCuatro')
    put(editor, at(editor, 'Dos tres', 3))
    reload(editor, 'Nuevo arriba\n\nUno\n\nDos tres\n\nCuatro')
    expect(around(editor)).toEqual(['Dos', ' tres'])
  })

  it('keeps what was selected, both ends', () => {
    const editor = open('Uno\n\nDos tres')
    put(editor, at(editor, 'Uno'), at(editor, 'tres', 4))
    reload(editor, 'Antes\n\nUno\n\nDos tres')
    const { from, to } = editor.state.selection
    expect(editor.state.doc.textBetween(from, to, '\n')).toBe('Uno\nDos tres')
  })

  it('finds its line by its text, the nearest one when two say the same', () => {
    const editor = open('Leche\n\nPan\n\nLeche')
    let second = -1
    let seen = 0
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text === 'Leche' && ++seen === 2) second = pos + 2
      return second === -1
    })
    put(editor, second)
    reload(editor, 'Leche\n\nPan\n\nAñadido\n\nLeche')
    // After «Añadido», so the second one, the nearest to where it was.
    expect(editor.state.doc.textBetween(0, editor.state.selection.head, '\n').endsWith('Añadido\nLe')).toBe(true)
  })

  it('when its line changed, goes to the line now where it was, at most at its end', () => {
    const editor = open('Uno\n\nDos tres\n\nCuatro')
    put(editor, at(editor, 'Dos tres', 6))
    reload(editor, 'Uno\n\nDos\n\nCuatro')
    expect(around(editor)).toEqual(['Dos', ''])
  })

  it('in a shorter text, stays in the last line', () => {
    const editor = open('Uno\n\nDos\n\nTres')
    put(editor, at(editor, 'Tres', 2))
    reload(editor, 'Solo')
    expect(around(editor)).toEqual(['So', 'lo'])
  })

  it('puts the cursor back without a step of its own to undo', () => {
    const plain = open('Uno\n\nDos')
    const kept = open('Uno\n\nDos')
    for (const editor of [plain, kept]) put(editor, at(editor, 'Dos', 1))
    plain.commands.setContent('Cero\n\nUno\n\nDos', { contentType: 'markdown', emitUpdate: false })
    reload(kept, 'Cero\n\nUno\n\nDos')
    expect(undoDepth(kept.state)).toBe(undoDepth(plain.state))
    expect(around(kept)).toEqual(['D', 'os'])
  })

  it('with a picture selected, does nothing more than the editor did', () => {
    const editor = open('Uno\n\n![foto](/api/attachments/00000000-0000-4000-8000-000000000000)\n\nDos')
    let image = -1
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'image') image = pos
      return image === -1
    })
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, image)))
    expect(() => reload(editor, 'Uno\n\nDos')).not.toThrow()
  })
})
