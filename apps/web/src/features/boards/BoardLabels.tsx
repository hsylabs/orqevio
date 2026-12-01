import type { BoardDTO } from '@orqevio/shared'
import { Pencil, Plus, Trash } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { keys, queryClient } from '../../lib/queries'
import { LabelChip, LabelForm, cardsWith, useLabelActions } from './LabelPicker'

/**
 * The board's labels, from its «⋯» menu: each with how many of its cards have it, to be made,
 * renamed, recoloured or deleted without opening a card.
 */
export function BoardLabelsDialog({ open, onOpenChange, board }: { open: boolean; onOpenChange: (open: boolean) => void; board: BoardDTO }) {
  const { t } = useTranslation('boards')
  const actions = useLabelActions(board)
  /** The label being made or changed, by id: one deleted meanwhile (in another tab) is not shown. */
  const [editing, setEditing] = useState<string | null>(null)
  const label = editing === 'new' ? 'new' : board.labels.find((l) => l.id === editing)
  const list = useRef<HTMLDivElement>(null)
  /** Which button of the list takes the focus back when the form closes. */
  const back = useRef<string | null>(null)

  const button = (key: string) => list.current?.querySelector<HTMLElement>(`[data-focus-key="${key}"]`)
  useEffect(() => {
    const key = back.current
    if (label || !key) return
    const target = button(key)
    // A label just made is on the board read again, and shows here a moment later: wait for it.
    const coming = !target && !board.labels.some((l) => l.id === key) && queryClient.getQueryData<BoardDTO>(keys.board(board.id))?.labels.some((l) => l.id === key)
    if (coming) return
    back.current = null
    // The label's own button, or, if it went, the one to make another.
    ;(target ?? button('new'))?.focus()
  }, [label, board.id, board.labels])

  function close(key: string) {
    back.current = key
    setEditing(null)
  }

  async function save(name: string, color: Parameters<typeof actions.create>[1]) {
    if (label === 'new') {
      const made = await actions.create(name, color)
      if (made) close(made.value.id)
    } else if (label && (await actions.update(label, name, color))) close(label.id)
  }

  async function remove(id: string) {
    const target = board.labels.find((l) => l.id === id)
    if (!target || !(await actions.remove(target))) return
    // Its row went: the focus goes to making another.
    if (editing) close('new')
    else button('new')?.focus()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o)
        if (!o) setEditing(null)
      }}
      title={t('labels.manageTitle')}
      description={t('labels.manageDescription')}
    >
      {label ? (
        <LabelForm
          key={label === 'new' ? 'new' : label.id}
          label={label}
          onSave={(name, color) => void save(name, color)}
          onDelete={label === 'new' ? undefined : () => void remove(label.id)}
          onBack={() => close(label === 'new' ? 'new' : label.id)}
        />
      ) : (
        <div ref={list} className="flex flex-col">
          {board.labels.length === 0 && <p className="pb-2 text-[13px] text-ink-3">{t('labels.empty')}</p>}
          <ul className="flex flex-col">
            {board.labels.map((l) => {
              const named = l.name ? { name: l.name } : null
              return (
                <li key={l.id} className="flex items-center gap-2 border-b border-line py-1.5 last:border-b-0">
                  <span className="flex min-w-0 flex-1">
                    <LabelChip label={l} />
                  </span>
                  <span className="shrink-0 text-[12.5px] text-ink-3 tabular-nums">{t('labels.cards', { count: cardsWith(board, l.id) })}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    iconOnly
                    icon={<Pencil />}
                    data-focus-key={l.id}
                    onClick={() => setEditing(l.id)}
                    aria-label={named ? t('labels.editNamed', named) : t('labels.editUnnamed')}
                  />
                  <Button size="sm" variant="ghost" iconOnly icon={<Trash />} onClick={() => void remove(l.id)} aria-label={named ? t('labels.deleteNamed', named) : t('labels.deleteUnnamed')} />
                </li>
              )
            })}
          </ul>
          <Button size="sm" variant="ghost" icon={<Plus />} data-focus-key="new" onClick={() => setEditing('new')} className="mt-2 self-start">
            {t('labels.create')}
          </Button>
        </div>
      )}
    </Dialog>
  )
}
