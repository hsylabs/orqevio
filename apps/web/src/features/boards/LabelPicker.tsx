import type { BoardDTO, LabelDTO, PaletteColor, TrashedDTO } from '@orqevio/shared'
import { Check, Pencil, Plus, Trash } from 'lucide-react'
import { type FormEvent, type ReactNode, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ColorPicker } from '../../components/ColorPicker'
import { Button } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirm'
import { Popover } from '../../components/ui/Popover'
import { del, errorMessage, patch, post } from '../../lib/api'
import { cn } from '../../lib/cn'
import { keys, queryClient } from '../../lib/queries'
import { toastTrashed, trashNote } from '../../lib/trash'

/** How many cards of the board, archived ones too, have the label. */
export const cardsWith = (board: BoardDTO, labelId: string) => board.labelCards[labelId] ?? 0

/**
 * What can be done to a board's labels, from a card's sheet or the board's own list: each saved,
 * the board read again, and what goes wrong said. A change can be undone from its notice. A label
 * some cards have is deleted once asked, saying how many: it goes from all of them, to the trash.
 */
export function useLabelActions(board: BoardDTO) {
  const { t } = useTranslation('boards')
  const confirm = useConfirm()
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.board(board.id) })
  /** `fn` done, and the board read again: what it gave, or null where it couldn't be done. */
  async function attempt<T>(fn: () => Promise<T>): Promise<{ value: T } | null> {
    try {
      const value = await fn()
      await refresh()
      return { value }
    } catch (error) {
      toast.error(errorMessage(error))
      return null
    }
  }
  return {
    create: (name: string, color: PaletteColor) => attempt(() => post<LabelDTO>(`/boards/${board.id}/labels`, { name: name.trim(), color })),
    /** Renamed or recoloured, with a notice that puts it back as it was. */
    async update(label: LabelDTO, name: string, color: PaletteColor) {
      const to = { name: name.trim(), color }
      // Saved as it was: nothing to send, nor to undo.
      if (to.name === label.name && to.color === label.color) return { value: undefined }
      const done = await attempt(() => patch(`/labels/${label.id}`, to))
      if (done)
        toast.success(to.name ? t('labels.changed', { name: to.name }) : t('labels.changedUnnamed'), {
          action: { label: t('actions.undo'), onClick: () => void attempt(() => patch(`/labels/${label.id}`, { name: label.name, color: label.color })) },
        })
      return done
    },
    async remove(label: LabelDTO) {
      const count = cardsWith(board, label.id)
      if (count > 0) {
        const ok = await confirm({
          title: label.name ? t('labels.deleteConfirm', { name: label.name }) : t('labels.deleteConfirmUnnamed'),
          description: `${t('labels.deleteUsed', { count })} ${trashNote()}`,
          confirmLabel: t('actions.delete'),
          danger: true,
        })
        if (!ok) return null
      }
      return attempt(async () => {
        const trashed = await del<TrashedDTO>(`/labels/${label.id}`)
        toastTrashed(label.name ? t('labels.deleted', { name: label.name }) : t('labels.deletedUnnamed'), trashed)
        // It came off every card that had it: an open one is read again.
        void queryClient.invalidateQueries({ queryKey: ['card'] })
        return trashed
      })
    },
  }
}

/** A label being made or changed: its name and colour, saved; and, for one that exists, deleted. */
export function LabelForm({
  label,
  onSave,
  onDelete,
  onBack,
}: {
  label: LabelDTO | 'new'
  onSave: (name: string, color: PaletteColor) => void
  onDelete?: () => void
  onBack: () => void
}) {
  const { t } = useTranslation(['boards', 'common'])
  const [name, setName] = useState(label === 'new' ? '' : label.name)
  const [color, setColor] = useState<PaletteColor>(label === 'new' ? 'cobalt' : label.color)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSave(name, color)
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 p-1">
      <p className="text-[12.5px] font-semibold">{label === 'new' ? t('labels.newTitle') : t('labels.editTitle')}</p>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('labels.namePlaceholder')} aria-label={t('labels.nameLabel')} maxLength={40} className="field h-8.5" autoFocus data-autofocus />
      <ColorPicker value={color} onChange={setColor} />
      <div className="flex items-center justify-between">
        {onDelete ? (
          <Button size="sm" variant="ghost" icon={<Trash />} onClick={onDelete} className="text-danger">
            {t('actions.delete')}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={onBack}>
            {t('actions.back')}
          </Button>
          <Button size="sm" variant="primary" type="submit">
            {t('common:actions.save')}
          </Button>
        </div>
      </div>
    </form>
  )
}

/** A label as it shows on cards: its colour and its name, or that it has none. */
export function LabelChip({ label }: { label: LabelDTO }) {
  const { t } = useTranslation('boards')
  return (
    <span className={cn('label-chip', `c-${label.color}`)}>
      <span dir="auto" className="truncate">{label.name || t('labels.unnamed')}</span>
    </span>
  )
}

export function LabelPicker({ board, selected, onChange, trigger }: { board: BoardDTO; selected: string[]; onChange: (ids: string[]) => void; trigger: ReactNode }) {
  const { t } = useTranslation(['boards', 'common'])
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<LabelDTO | 'new' | null>(null)
  const actions = useLabelActions(board)
  /** While deleting asks, in a dialog of its own, the list stays open behind it. */
  const asking = useRef(false)

  async function save(label: LabelDTO | 'new', name: string, color: PaletteColor) {
    if (label === 'new') {
      const made = await actions.create(name, color)
      if (!made) return
      onChange([...selected, made.value.id])
    } else if (!(await actions.update(label, name, color))) return
    setEditing(null)
  }

  async function remove(label: LabelDTO) {
    asking.current = true
    const removed = await actions.remove(label).finally(() => {
      asking.current = false
    })
    // The server took it off the card, as off every other: nothing to save from what it had.
    if (removed) setEditing(null)
  }

  return (
    <Popover
      trigger={trigger}
      className="w-[280px]"
      open={open}
      onOpenChange={(o) => {
        if (!o && asking.current) return
        setOpen(o)
        if (!o) setEditing(null)
      }}
    >
      {editing ? (
        <LabelForm
          key={editing === 'new' ? 'new' : editing.id}
          label={editing}
          onSave={(name, color) => void save(editing, name, color)}
          onDelete={editing === 'new' ? undefined : () => void remove(editing)}
          onBack={() => setEditing(null)}
        />
      ) : (
        <div className="flex flex-col">
          <p className="px-2 pt-1 pb-2 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">{t('labels.title')}</p>
          {board.labels.length === 0 && <p className="px-2 pb-2 text-[12.5px] text-ink-3">{t('labels.empty')}</p>}
          {board.labels.map((l) => {
            const on = selected.includes(l.id)
            return (
              <div key={l.id} className="group flex items-center gap-1 rounded-[8px] hover:bg-hover">
                <button
                  type="button"
                  onClick={() => onChange(on ? selected.filter((id) => id !== l.id) : [...selected, l.id])}
                  aria-pressed={on}
                  className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5"
                >
                  <span className={cn('grid size-4 shrink-0 place-items-center rounded-[5px] border', on ? 'border-accent bg-accent' : 'border-line-strong')}>
                    {on && <Check className="size-3 text-accent-ink" strokeWidth={3} />}
                  </span>
                  <LabelChip label={l} />
                </button>
                <button type="button" onClick={() => setEditing(l)} aria-label={l.name ? t('labels.editNamed', { name: l.name }) : t('labels.editUnnamed')} className="me-1 grid size-6 place-items-center rounded-[6px] text-ink-3 opacity-0 group-hover:opacity-100 hover:bg-press hover:text-ink focus-visible:opacity-100">
                  <Pencil className="size-3.5" />
                </button>
              </div>
            )
          })}
          <button type="button" onClick={() => setEditing('new')} className="mt-1 flex items-center gap-2 rounded-[8px] px-2 py-1.5 text-[13px] text-ink-2 hover:bg-hover hover:text-ink">
            <Plus className="size-4" />
            {t('labels.create')}
          </button>
        </div>
      )}
    </Popover>
  )
}
