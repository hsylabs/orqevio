// @vitest-environment jsdom
import { Editor } from '@tiptap/core'
import i18next from 'i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import docs from '../src/i18n/locales/es/docs.json'
import docsEn from '../src/i18n/locales/en/docs.json'
import { documentExtensions } from '../src/features/docs/editor/markdown'
import { columnsIn, tableData } from '../src/features/docs/editor/table-view'
import { TableTotals, chooseTotal, choicesOf, totalButton, totalsStorage } from '../src/features/docs/editor/table-totals'
import { type DecimalSign, decimalSignOf, decimalSignOfColumn, figuresOf, totalOf } from '../src/features/docs/editor/totals'

// Under a page's table, its columns of numbers add up, as in Notion; the Markdown stays the table,
// as agents and GitHub read it, and the calculation chosen for a column is remembered in this browser.

const sum = (texts: string[], language: DecimalSign = ',') => {
  const figures = figuresOf(texts, language)
  return figures.numeric ? figures.sum : null
}

describe('numbers as people write them', () => {
  it('the decimal sign of each language', () => {
    expect(decimalSignOf('es')).toBe(',')
    expect(decimalSignOf('de')).toBe(',')
    expect(decimalSignOf('en')).toBe('.')
    expect(decimalSignOf('ja')).toBe('.')
  })

  it('whole numbers, decimals and thousands, in the language of the app', () => {
    expect(sum(['2', '1', '', '3'])).toBe(6)
    expect(sum(['1,5', '2,25'])).toBe(3.75)
    expect(sum(['1.234,5', '10'])).toBe(1244.5)
    expect(sum(['1.234', '1'])).toBe(1235)
    // Each sign before three digits, and one alone: it groups thousands, whatever the language.
    expect(sum(['1.234', '1'], '.')).toBe(1235)
    expect(sum(['1 234,5', '1\u202f000'])).toBe(2234.5)
    expect(sum(['-2', '\u22121', '+5'])).toBe(2)
    expect(sum(['.5', '1'], '.')).toBe(1.5)
  })

  it('a column says its decimal sign when a cell can only mean one', () => {
    expect(decimalSignOfColumn(['1.5', '1.250'], ',')).toBe('.')
    expect(sum(['1.5', '1.250'])).toBe(2.75)
    expect(decimalSignOfColumn(['1,5', '1,250'], '.')).toBe(',')
    expect(decimalSignOfColumn(['1.234.567', '2'], '.')).toBe(',')
    expect(decimalSignOfColumn(['1.250', '2'], ',')).toBe(',')
    // Cells that contradict each other leave it to the language.
    expect(decimalSignOfColumn(['1.5', '1,5'], ',')).toBe(',')
  })

  it('a currency or a unit, the same in every cell', () => {
    expect(figuresOf(['12 €', '3,50 €'], ',')).toMatchObject({ numeric: true, sum: 15.5, decimals: 2, after: ' €' })
    expect(figuresOf(['$5', '$7.25'], '.')).toMatchObject({ numeric: true, sum: 12.25, before: '$' })
    expect(figuresOf(['2 h', '1,5 h', '3'], ',')).toMatchObject({ numeric: true, sum: 6.5, after: ' h' })
    expect(figuresOf(['50%', '25%'], '.')).toMatchObject({ numeric: true, sum: 75, after: '%' })
    expect(sum(['12 €', '$3'])).toBeNull()
    expect(sum(['2 h', '3 km'])).toBeNull()
  })

  it('the currencies written in letters', () => {
    expect(figuresOf(['12,50 zł', '7 zł'], ',')).toMatchObject({ numeric: true, sum: 19.5, after: ' zł' })
    expect(figuresOf(['5,000원', '300원'], '.')).toMatchObject({ numeric: true, sum: 5300, after: '원' })
    expect(figuresOf(['Rp 5.000', 'Rp 300'], ',')).toMatchObject({ numeric: true, sum: 5300 })
    for (const unit of ['kr', 'TL', 'руб.', 'đ', 'บาท', 'ر.س']) expect(figuresOf([`5 ${unit}`, `7 ${unit}`], ','), unit).toMatchObject({ numeric: true, sum: 12, after: ` ${unit}` })
    for (const unit of ['元', '円']) expect(figuresOf([`5${unit}`, `7${unit}`], '.'), unit).toMatchObject({ numeric: true, sum: 12, after: unit })
  })

  it('text, dates and times are not numbers', () => {
    for (const text of ['Pera', '05-12-2026', '12.05.2026', '10:30', '1 2', '1,2,3', '2 horas', '']) expect(sum([text]), text).toBeNull()
    expect(sum(['2', 'Pera'])).toBeNull()
    // A day and its month, the time of day.
    for (const texts of [['3 dic', '15 dic'], ['12 May', '1 May'], ['9 am', '10 am'], ['3 pm']]) expect(sum(texts), texts.join()).toBeNull()
  })

  it('codes are not quantities: postcodes, phone numbers', () => {
    expect(sum(['08001', '28013'])).toBeNull()
    expect(sum(['+34 600 123 456', '+34 611 222 333'])).toBeNull()
    expect(sum(['0,5', '1'])).toBe(1.5)
    expect(sum(['+5', '0'])).toBe(5)
  })

  it('a dash says there is nothing in the cell', () => {
    expect(figuresOf(['2', '-', '—', '3'], ',')).toMatchObject({ numeric: true, sum: 5, filled: 2 })
    expect(sum(['-', '—'])).toBeNull()
  })

  it('the same sum in every language when the cells could be read either way', () => {
    for (const language of [',', '.'] as const) {
      expect(sum(['1.500', '2.000'], language), language).toBe(3500)
      expect(sum(['1,500', '2,000'], language), language).toBe(3500)
      // A cell that can only be read one way says it for the others.
      expect(sum(['1.500', '2,5'], language), language).toBe(1502.5)
    }
  })
})

describe('the totals', () => {
  it('a sum shows the decimals its cells write; an average up to two more', () => {
    const figures = figuresOf(['1,5', '2', '0,1', '0,2'], ',')
    expect(totalOf(figures, 'sum', 'es')).toBe('3,8')
    expect(totalOf(figures, 'average', 'es')).toBe('0,95')
    expect(totalOf(figures, 'count', 'es')).toBe('4')
    expect(totalOf(figures, 'none', 'es')).toBeNull()
    expect(totalOf(figuresOf(['1', '2', '2'], ','), 'average', 'en')).toBe('1.67')
    expect(totalOf(figuresOf(['1200', '34'], ','), 'sum', 'de')).toBe('1.234')
  })

  it('with its currency or unit, where the cells write it', () => {
    expect(totalOf(figuresOf(['12 €', '3,50 €'], ','), 'sum', 'es')).toBe('15,5 €')
    expect(totalOf(figuresOf(['$5', '$7.25'], '.'), 'sum', 'en')).toBe('$12.25')
    expect(totalOf(figuresOf(['2 h', '1 h'], ','), 'average', 'es')).toBe('1,5 h')
  })

  it('text is only counted', () => {
    const figures = figuresOf(['Pera', '', 'Uva'], ',')
    expect(totalOf(figures, 'count', 'es')).toBe('2')
    expect(totalOf(figures, 'sum', 'es')).toBeNull()
  })
})

describe('in the editor of a page', () => {
  const HOURS = ['| Nombre | Fecha | Horas | Texto |', '| --- | --- | ---: | --- |', '| Ana | 2026-12-01 | 2 | Cierre |', '| Ana | 2026-12-03 | 1 | |'].join('\n')
  const editors: Editor[] = []

  beforeAll(async () => {
    await i18next.init({ lng: 'es', resources: { es: { docs }, en: { docs: docsEn } }, ns: ['docs'] })
  })
  beforeEach(() => localStorage.clear())
  afterEach(async () => {
    editors.splice(0).forEach((e) => e.destroy())
    await i18next.changeLanguage('es')
  })

  function open(content: string, scope = 'page-1') {
    const element = document.body.appendChild(document.createElement('div'))
    const editor = new Editor({ element, extensions: [...documentExtensions(), TableTotals.configure({ scope })], content, contentType: 'markdown' })
    editors.push(editor)
    return editor
  }
  const totals = (editor: Editor) =>
    [...editor.view.dom.querySelectorAll<HTMLButtonElement>('tfoot.orq-table-totals button')].map((button) => ({
      shown: button.classList.contains('is-empty') ? '' : button.textContent,
      name: button.getAttribute('aria-label'),
    }))

  it('the hours of a register add up under their column; the Markdown stays the table', () => {
    const markdown = `Horas extras\n\n${HOURS}\n\nFin`
    const editor = open(markdown)
    expect(totals(editor)).toEqual([
      { shown: '', name: 'Cálculo de «Nombre»: Calcular' },
      { shown: '', name: 'Cálculo de «Fecha»: Calcular' },
      { shown: 'Suma 3', name: 'Cálculo de «Horas»: Suma 3' },
      { shown: '', name: 'Cálculo de «Texto»: Calcular' },
    ])
    // Under the rows, aligned as its column is; never a cell of the table's own.
    const foot = editor.view.dom.querySelector('tfoot.orq-table-totals')!
    expect(foot.getAttribute('contenteditable')).toBe('false')
    expect(foot.querySelectorAll('td')[2]!.style.textAlign).toBe('right')
    expect(editor.view.dom.querySelectorAll('tbody tr')).toHaveLength(3)
    // What it saves is what the same page saves without totals: they never reach the Markdown.
    const plain = new Editor({ element: document.body.appendChild(document.createElement('div')), extensions: documentExtensions(), content: markdown, contentType: 'markdown' })
    editors.push(plain)
    expect(editor.getMarkdown()).toBe(plain.getMarkdown())
    expect(JSON.stringify(editor.getJSON())).toBe(JSON.stringify(plain.getJSON()))
  })

  it('follows the table as it changes', () => {
    const editor = open(HOURS)
    let at = -1
    editor.state.doc.descendants((node, pos) => {
      if (at < 0 && node.type.name === 'paragraph' && node.textContent === '1') at = pos + 1
    })
    editor.chain().setTextSelection({ from: at, to: at + 1 }).insertContent('4,5').run()
    expect(totals(editor)[2]!.shown).toBe('Suma 6,5')
  })

  it('a calculation chosen is remembered for the page, by the name of its column', () => {
    chooseTotal('page-1', 'Horas', 'average')
    chooseTotal('page-1', 'Nombre', 'count')
    const editor = open(HOURS)
    expect(totals(editor).map((total) => total.shown)).toEqual(['Recuento 2', '', 'Media 1,5', ''])
    expect(open(HOURS, 'page-2').view.dom.querySelector('tfoot')!.textContent).toContain('Suma 3')

    // Chosen from its menu: drawn again at once.
    const button = editor.view.dom.querySelectorAll<HTMLButtonElement>('tfoot button')[2]!
    expect(totalButton(button)).toMatchObject({ name: 'Horas', mode: 'average', modes: ['sum', 'average', 'count', 'none'] })
    chooseTotal('page-1', 'Horas', 'none')
    totalsStorage(editor)!.refresh!()
    expect(totals(editor)[2]).toEqual({ shown: '', name: 'Cálculo de «Horas»: Calcular' })
    expect(choicesOf('page-1')).toEqual({ Horas: 'none', Nombre: 'count' })
  })

  it('a sum chosen for a column that no longer holds numbers gives way to none', () => {
    chooseTotal('page-1', 'Nombre', 'sum')
    expect(totals(open(HOURS))[0]!.shown).toBe('')
    expect(totalButton(open(HOURS).view.dom.querySelector<HTMLButtonElement>('tfoot button')!)?.modes).toEqual(['count', 'none'])
  })

  it('a table of text alone has no totals, unless a count was chosen for one of its columns', () => {
    const text = ['| Fruta | Color |', '| --- | --- |', '| Pera | Verde |'].join('\n')
    expect(open(text).view.dom.querySelector('tfoot')).toBeNull()
    chooseTotal('page-1', 'Color', 'count')
    expect(totals(open(text)).map((total) => total.shown)).toEqual(['', 'Recuento 1'])
  })

  it('a key, a cut or a paste on a totals button never reaches the text', () => {
    const editor = open(`Antes\n\n${HOURS}`)
    editor.commands.selectAll()
    const button = editor.view.dom.querySelectorAll<HTMLButtonElement>('tfoot button')[2]!
    button.focus()
    expect(document.activeElement).toBe(button)
    const before = editor.getMarkdown()
    const events = [
      new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }),
      new KeyboardEvent('keypress', { key: ' ', charCode: 32, keyCode: 32, bubbles: true, cancelable: true }),
      new KeyboardEvent('keydown', { key: 'x', bubbles: true, cancelable: true }),
    ]
    for (const event of events) {
      button.dispatchEvent(event)
      expect(editor.getMarkdown(), event.type + event.key).toBe(before)
    }
    for (const type of ['cut', 'paste']) {
      const event = new Event(type, { bubbles: true, cancelable: true })
      editor.view.dom.dispatchEvent(event)
      expect(event.defaultPrevented, type).toBe(true)
      expect(editor.getMarkdown(), type).toBe(before)
    }
    expect(editor.getMarkdown()).toBe(before)
  })

  it('the arrow keys go from one button of the row to another; Tab stops at one', () => {
    const editor = open(HOURS)
    const buttons = [...editor.view.dom.querySelectorAll<HTMLButtonElement>('tfoot button')]
    expect(buttons.map((button) => button.tabIndex)).toEqual([0, -1, -1, -1])
    buttons[0]!.focus()
    buttons[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(buttons[1])
    buttons[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(buttons[3])
    expect(buttons.map((button) => button.tabIndex)).toEqual([-1, -1, -1, 0])
  })

  it('a calculation chosen in another tab of this browser', () => {
    const editor = open(HOURS)
    chooseTotal('page-1', 'Horas', 'average')
    window.dispatchEvent(new StorageEvent('storage', { key: 'orqevio.tableTotals.page-1' }))
    expect(totals(editor)[2]!.shown).toBe('Media 1,5')
  })

  it('in the language the app turns to', async () => {
    const editor = open(HOURS)
    await i18next.changeLanguage('en')
    expect(totals(editor)[2]).toEqual({ shown: 'Sum 3', name: 'Calculation for “Horas”: Sum 3' })
  })

  it('choices stored by an older or a broken copy are left out', () => {
    localStorage.setItem('orqevio.tableTotals.page-1', JSON.stringify({ Horas: 'median', Nombre: 'count', Texto: 3 }))
    expect(choicesOf('page-1')).toEqual({ Nombre: 'count' })
    localStorage.setItem('orqevio.tableTotals.page-1', '[1]')
    expect(choicesOf('page-1')).toEqual({})
  })
})

describe('what the view of a table reads of it', () => {
  it('keeps the lines of a cell apart, so it adds up what the totals under the table do', () => {
    const markdown = '| Nombre | Horas |\n| --- | --- |\n| Ana<br>y Eva | 1<br>234 |\n| $x^2$ | 2 |'
    const editor = new Editor({ element: document.body.appendChild(document.createElement('div')), extensions: documentExtensions(), content: markdown, contentType: 'markdown' })
    const data = tableData(editor.state.doc.firstChild!)
    editor.destroy()
    expect(data.rows).toEqual([['Ana\ny Eva', '1\n234'], ['$x^2$', '2']])
    expect(data.keys).toEqual(['Nombre', 'Horas'])
    // «1» over «234» is not 1234: the column is not one of numbers, as under the table.
    expect(columnsIn(data, 'es')[1]!.kind).toBe('text')
  })
})
