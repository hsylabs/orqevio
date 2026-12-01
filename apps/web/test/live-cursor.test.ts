// @vitest-environment jsdom
import { Editor } from '@tiptap/core'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import i18next from 'i18next'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import docs from '../src/i18n/locales/es/docs.json'
import { replaceKeepingCursor } from '../src/features/docs/editor/lines'
import { documentExtensions } from '../src/features/docs/editor/markdown'
import { setToggleOpen, showTogglesAsBefore, togglesShown } from '../src/features/docs/editor/toggle'

// A page or a card read again whole, after another tab or an agent saved it: the cursor, or what
// was selected, stays where it was, not at the end of the text.
const editors: Editor[] = []
afterEach(() => editors.splice(0).forEach((e) => e.destroy()))
beforeAll(() => i18next.init({ lng: 'es', resources: { es: { docs } }, ns: ['docs'] }))

function open(content: string) {
  const editor = new Editor({ extensions: documentExtensions(), content, contentType: 'markdown' })
  editors.push(editor)
  return editor
}

/** Where the `nth` (from 1) node that passes `test` starts. */
function find(editor: Editor, test: (node: Editor['state']['doc']) => boolean, nth = 1) {
  let found = -1
  let seen = 0
  editor.state.doc.descendants((node, pos) => {
    if (found === -1 && test(node) && ++seen === nth) found = pos
    return found === -1
  })
  if (found === -1) throw new Error('not found')
  return found
}

/** Where the `nth` text with `text` in it has it, plus `offset`. */
function at(editor: Editor, text: string, offset = 0, nth = 1) {
  const pos = find(editor, (node) => node.isText && node.text!.includes(text), nth)
  return pos + editor.state.doc.nodeAt(pos)!.text!.indexOf(text) + offset
}

function put(editor: Editor, anchor: number, head = anchor) {
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, anchor, head)))
}

/** As a page or a card reads its text again: the toggles as the reader left them, and the cursor. */
function reload(editor: Editor, markdown: string) {
  const shown = togglesShown(editor.state.doc)
  replaceKeepingCursor(editor, () => {
    editor.commands.setContent(markdown, { contentType: 'markdown', emitUpdate: false })
    showTogglesAsBefore(editor, shown)
  })
}

/** What is typed next lands here: the text with a «|» where the cursor is. */
function typed(editor: Editor) {
  editor.view.dispatch(editor.state.tr.insertText('|'))
  return editor.getMarkdown().trim()
}

describe('a text read again whole', () => {
  it('keeps the cursor on its line when a paragraph comes in above it', () => {
    const editor = open('Uno\n\nDos tres\n\nCuatro')
    put(editor, at(editor, 'Dos tres', 3))
    reload(editor, 'Nuevo arriba\n\nUno\n\nDos tres\n\nCuatro')
    expect(typed(editor)).toBe('Nuevo arriba\n\nUno\n\nDos| tres\n\nCuatro')
  })

  it('keeps what was selected, both ends, when the change is elsewhere', () => {
    const editor = open('Uno\n\nDos tres')
    put(editor, at(editor, 'Uno'), at(editor, 'tres', 4))
    reload(editor, 'Antes\n\nUno\n\nDos tres')
    const { from, to } = editor.state.selection
    expect(editor.state.doc.textBetween(from, to, '\n')).toBe('Uno\nDos tres')
  })

  it('stays on its own line of two that say the same, wherever lines come in', () => {
    const editor = open('Leche\n\nPan\n\nLeche')
    put(editor, at(editor, 'Leche', 2, 2))
    reload(editor, 'Leche\n\nAñadido\n\nOtro\n\nPan\n\nLeche')
    expect(typed(editor)).toBe('Leche\n\nAñadido\n\nOtro\n\nPan\n\nLe|che')
  })

  it('stays in its own empty cell of a table', () => {
    const editor = open('Intro\n\n| a | b |\n| --- | --- |\n|  | c |\n|  | d |')
    const emptyCell = (n: number) => find(editor, (node) => node.type.name === 'tableCell' && node.textContent === '', n)
    put(editor, emptyCell(2) + 2)
    reload(editor, 'Arriba\n\nIntro\n\n| a | b |\n| --- | --- |\n|  | c |\n|  | d |')
    expect(typed(editor)).toMatch(/\|\s*\|\s*c\s*\|\n\|\s*\\?\|\s*\|\s*d\s*\|$/)
  })

  it('when its line changed, goes back to it as a cursor, never as a selection of other text', () => {
    const editor = open('Uno\n\nDos tres\n\nCuatro')
    put(editor, at(editor, 'tres'), at(editor, 'tres', 4))
    reload(editor, 'Uno\n\nDos cuatro\n\nCuatro')
    expect(editor.state.selection.empty).toBe(true)
    expect(typed(editor)).toBe('Uno\n\nDos cuatro|\n\nCuatro')
  })

  it('when its line is gone, goes to the line now where it was, at most at its end', () => {
    const editor = open('Uno\n\nDos tres\n\nCuatro')
    put(editor, at(editor, 'Dos tres', 6))
    reload(editor, 'Uno\n\nDos\n\nCuatro')
    expect(typed(editor)).toBe('Uno\n\nDos|\n\nCuatro')
  })

  it('in a shorter text, stays in the last line', () => {
    const editor = open('Uno\n\nDos\n\nTres')
    put(editor, at(editor, 'Tres', 2))
    reload(editor, 'Solo')
    expect(typed(editor)).toBe('So|lo')
  })

  it('keeps a selected formula selected, so Enter still opens it', () => {
    const editor = open('Uno\n\nArea $\\pi r^2$ aquí')
    const formula = find(editor, (node) => node.type.name === 'inlineMath')
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, formula)))
    reload(editor, 'Nuevo\n\nUno\n\nArea $\\pi r^2$ aquí')
    const { selection } = editor.state
    expect(selection instanceof NodeSelection && selection.node.type.name).toBe('inlineMath')
  })

  it('keeps a selected picture selected, and selects nothing else when its line changed', () => {
    const image = '![foto](/api/attachments/00000000-0000-4000-8000-000000000000)'
    const editor = open(`Uno\n\n${image}\n\nDos`)
    const select = () => editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, find(editor, (node) => node.type.name === 'image'))))
    select()
    reload(editor, `Cero\n\nUno\n\n${image}\n\nDos`)
    const { selection } = editor.state
    expect(selection instanceof NodeSelection && selection.node.type.name).toBe('image')
    // Gone with its line: a cursor, with nothing selected that a key would delete.
    reload(editor, 'Cero\n\nUno\n\nDos')
    expect(editor.state.selection.empty).toBe(true)
    expect(editor.state.doc.textContent).toBe('CeroUnoDos')
  })

  it('keeps out of a selection what came in right at its end, or right at its start', () => {
    const editor = open('Dos tres')
    put(editor, at(editor, 'Dos'), at(editor, 'Dos', 3))
    reload(editor, 'DosX tres')
    let { from, to } = editor.state.selection
    expect(editor.state.doc.textBetween(from, to)).toBe('Dos')
    // Selected backwards, the same.
    put(editor, at(editor, 'tres', 4), at(editor, 'tres'))
    reload(editor, 'DosX Ytres')
    ;({ from, to } = editor.state.selection)
    expect(editor.state.doc.textBetween(from, to)).toBe('tres')
  })

  it('keeps what was selected in a toggle the reader opened when the change is elsewhere', () => {
    const editor = open('<details>\n<summary>Notas</summary>\n\nDentro del desplegable\n\n</details>\n\nFin')
    setToggleOpen(editor, find(editor, (node) => node.type.name === 'toggle'), true)
    put(editor, at(editor, 'Dentro'), at(editor, 'Dentro', 6))
    reload(editor, '<details>\n<summary>Notas</summary>\n\nDentro del desplegable\n\n</details>\n\nFin y algo más')
    const { from, to } = editor.state.selection
    expect(editor.state.doc.textBetween(from, to)).toBe('Dentro')
  })

  it('stays on its own of two lines that say the same when the text changed above and below it', () => {
    const editor = open('Leche\n\nPan\n\nLeche\n\nFin')
    put(editor, at(editor, 'Leche', 2, 2))
    reload(editor, 'Uno\n\nDos\n\nTres\n\nLeche\n\nPan\n\nLeche\n\nFin de la lista')
    expect(typed(editor)).toBe('Uno\n\nDos\n\nTres\n\nLeche\n\nPan\n\nLe|che\n\nFin de la lista')
  })
})

