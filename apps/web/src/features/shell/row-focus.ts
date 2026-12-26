/**
 * A project moved between the sidebar's two lists is drawn anew, and the focus that was on its row,
 * or on the dialog opened from it, is lost with the old one: it is given to the new row. Not once
 * the person has pressed a key or the pointer meanwhile.
 */
export function refocusRow(id: string) {
  const find = () => document.querySelector<HTMLElement>(`[data-row="${id}"]`)
  const old = find()
  const until = performance.now() + 3000
  let frame = 0
  const stop = () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('keydown', stop, true)
    window.removeEventListener('pointerdown', stop, true)
  }
  const watch = () => {
    if (performance.now() > until) return stop()
    const now = document.activeElement
    const row = find()
    // Only the row drawn anew: the old one would take the focus away again with it.
    if (row && row !== old && (!now || now === document.body || !now.isConnected)) {
      row.focus()
      return stop()
    }
    frame = requestAnimationFrame(watch)
  }
  window.addEventListener('keydown', stop, true)
  window.addEventListener('pointerdown', stop, true)
  frame = requestAnimationFrame(watch)
}
