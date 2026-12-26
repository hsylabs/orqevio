import type { CardDetailDTO, ChecklistDTO, TrashedDTO } from '@orqevio/shared'
import {
  type Announcements,
  DndContext,
  type DragEndEvent,
  type DragStartEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Ellipsis, GripVertical, ListChecks, Plus, Trash, X } from 'lucide-react'
import { type FormEvent, type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Checkbox } from '../../components/ui/Checkbox'
import { MenuContent, MenuItem, MenuRoot, MenuTrigger } from '../../components/ui/Menu'
import { del, errorMessage, patch, post } from '../../lib/api'
import { cn } from '../../lib/cn'
import { keys, queryClient } from '../../lib/queries'
import { toastTrashed } from '../../lib/trash'
import { isConverting } from '../../lib/ime'

type Item = ChecklistDTO['items'][number]
type DragMessage = 'picked' | 'over' | 'dropped' | 'cancelled'

/**
 * Dragged as the cards are: a mouse at once, a finger after resting a moment on the handle (so a
 * swipe still scrolls the sheet), the keyboard with space, the arrows and space again.
 */
function useDragSensors() {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] } }),
  )
}

/**
 * What a screen reader hears while one of `ids` is dragged: what it is, and where it would go. Said
 * from `container`, in the sheet: outside it, the open sheet hides it from screen readers.
 */
function useAnnouncements(kind: 'item' | 'checklist', ids: string[], name: (id: string) => string, container: HTMLElement | null) {
  const { t } = useTranslation('boards')
  const say = (id: string | number, message: DragMessage, at: string | number = id) => {
    const position = ids.indexOf(String(at))
    return t(`drag.${kind}.${message}`, { title: name(String(id)), position: (position < 0 ? ids.indexOf(String(id)) : position) + 1, total: ids.length })
  }
  return {
    announcements: {
      onDragStart: ({ active }) => say(active.id, 'picked'),
      onDragOver: ({ active, over }) => say(active.id, 'over', over?.id),
      onDragEnd: ({ active, over }) => say(active.id, 'dropped', over?.id),
      onDragCancel: ({ active }) => say(active.id, 'cancelled'),
    } satisfies Announcements,
    screenReaderInstructions: { draggable: t('drag.instructions') },
    container: container ?? undefined,
  }
}

/**
 * The handle a drag started from takes the focus, as a key pressed on it would: Escape then
 * cancels the drag instead of closing the sheet, also where a click doesn't focus a button (Safari,
 * Firefox on a Mac).
 */
const focusHandle = ({ activatorEvent }: DragStartEvent) => ((activatorEvent.target as Element | null)?.closest('button') as HTMLElement | null)?.focus()

/** Where `active` goes among `ids` when dropped on `over`, or null when it stays. */
function dropped(ids: string[], { active, over }: DragEndEvent) {
  if (!over || active.id === over.id) return null
  const from = ids.indexOf(String(active.id))
  const to = ids.indexOf(String(over.id))
  return from < 0 || to < 0 ? null : { from, to }
}

/**
 * The handle a checklist or an item is dragged by, in the room left of it. While it drags, Escape
 * cancels the move and doesn't close the sheet.
 */
function Handle({ sortable, label, className }: { sortable: ReturnType<typeof useSortable>; label: string; className?: string }) {
  return (
    <button
      type="button"
      ref={sortable.setActivatorNodeRef}
      {...sortable.attributes}
      {...sortable.listeners}
      aria-roledescription={undefined}
      aria-label={label}
      data-own-escape={sortable.isDragging || undefined}
      className={cn(
        'absolute grid size-7 cursor-grab place-items-center rounded-[6px] text-ink-3 opacity-0 select-none group-hover/drag:opacity-100 pointer-coarse:opacity-100 hover:bg-hover hover:text-ink focus-visible:opacity-100 active:cursor-grabbing',
        sortable.isDragging && 'opacity-100',
        className,
      )}
    >
      <GripVertical className="size-3.5" />
    </button>
  )
}

/** A checklist or an item in its list, moved by its handle. */
function Sortable({
  id,
  as: Tag,
  label,
  className,
  children,
}: {
  id: string
  as: 'section' | 'li'
  label?: string
  className?: string
  children: (sortable: ReturnType<typeof useSortable>) => ReactNode
}) {
  const sortable = useSortable({ id })
  return (
    <Tag
      ref={sortable.setNodeRef}
      aria-label={label}
      style={{ transform: CSS.Translate.toString(sortable.transform), transition: sortable.transition }}
      className={cn('relative', sortable.isDragging && 'z-10 rounded-[8px] bg-surface shadow-md', className)}
    >
      {children(sortable)}
    </Tag>
  )
}

export function Checklists({ card }: { card: CardDetailDTO }) {
  const { t } = useTranslation('boards')
  const sensors = useDragSensors()
  const listIds = card.checklists.map((cl) => cl.id)
  const [said, setSaid] = useState<HTMLElement | null>(null)
  const lists = useAnnouncements('checklist', listIds, (id) => card.checklists.find((cl) => cl.id === id)?.title ?? '', said)
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.card(card.id) }),
      queryClient.invalidateQueries({ queryKey: keys.board(card.boardId) }),
    ])

  /**
   * Optimistically changes the checklists inside the cached card detail. A reading of the card
   * already on its way holds them as they were, and would show that again: it is called off, which
   * keeps what was just written.
   */
  const patchLocally = (fn: (lists: ChecklistDTO[]) => ChecklistDTO[]) => {
    queryClient.setQueryData<CardDetailDTO>(keys.card(card.id), (prev) => (prev ? { ...prev, checklists: fn(prev.checklists) } : prev))
    void queryClient.cancelQueries({ queryKey: keys.card(card.id) })
  }

  /** Optimistically patches one item inside the cached card detail. */
  const patchItemLocally = (itemId: string, fn: (i: Item) => Item | null) =>
    patchLocally((all) =>
      all.map((cl) => ({
        ...cl,
        items: cl.items.flatMap((i) => {
          if (i.id !== itemId) return [i]
          const next = fn(i)
          return next ? [next] : []
        }),
      })),
    )

  async function run(fn: () => Promise<unknown>) {
    try {
      await fn()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      await refresh()
    }
  }

  function moveList(event: DragEndEvent) {
    const move = dropped(listIds, event)
    if (!move) return
    patchLocally((all) => arrayMove(all, move.from, move.to))
    void run(() => patch(`/checklists/${event.active.id}`, { index: move.to }))
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={focusHandle} onDragEnd={moveList} accessibility={lists}>
      <SortableContext items={listIds} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-5">
          {card.checklists.map((cl) => (
            <Sortable key={cl.id} id={cl.id} as="section" label={cl.title}>
              {(sortable) => (
                <Checklist
                  list={cl}
                  said={said}
                  handle={<Handle sortable={sortable} label={t('checklist.move', { title: cl.title })} className="top-1/2 -start-8 -translate-y-1/2" />}
                  run={run}
                  patchItemLocally={patchItemLocally}
                  moveItem={(move, itemId) => {
                    patchLocally((all) => all.map((l) => (l.id === cl.id ? { ...l, items: arrayMove(l.items, move.from, move.to) } : l)))
                    void run(() => patch(`/checklist-items/${itemId}`, { index: move.to }))
                  }}
                />
              )}
            </Sortable>
          ))}
        </div>
      </SortableContext>
      <div ref={setSaid} />
    </DndContext>
  )
}

/** One checklist: its title, progress and items, which move within it. */
function Checklist({
  list: cl,
  said,
  handle,
  run,
  patchItemLocally,
  moveItem,
}: {
  list: ChecklistDTO
  said: HTMLElement | null
  handle: ReactNode
  run: (fn: () => Promise<unknown>) => Promise<void>
  patchItemLocally: (itemId: string, fn: (i: Item) => Item | null) => void
  moveItem: (move: { from: number; to: number }, itemId: string) => void
}) {
  const { t } = useTranslation('boards')
  const sensors = useDragSensors()
  const itemIds = cl.items.map((i) => i.id)
  const items = useAnnouncements('item', itemIds, (id) => cl.items.find((i) => i.id === id)?.text ?? '', said)
  const done = cl.items.filter((i) => i.done).length
  const pct = cl.items.length ? Math.round((done / cl.items.length) * 100) : 0
  return (
    <>
      {/* Its handle shows by its title, each item's by the item. */}
      <div className="group/drag relative flex items-center gap-2">
        {handle}
        <ListChecks className="size-4 text-ink-3" />
        <EditableText value={cl.title} onSave={(title) => run(() => patch(`/checklists/${cl.id}`, { title }))} className="text-[13.5px] font-semibold" label={t('checklist.titleLabel')} />
        <span className="ms-auto font-mono text-[11px] text-ink-3 tabular">
          {done}/{cl.items.length}
        </span>
        <MenuRoot>
          <MenuTrigger asChild>
            <button type="button" aria-label={t('checklist.actions')} className="grid size-6 place-items-center rounded-[6px] text-ink-3 hover:bg-hover hover:text-ink">
              <Ellipsis className="size-4" />
            </button>
          </MenuTrigger>
          <MenuContent>
            <MenuItem icon={<Trash />} danger onSelect={() => void run(async () => toastTrashed(t('checklist.deleted', { name: cl.title }), await del<TrashedDTO>(`/checklists/${cl.id}`)))}>
              {t('checklist.delete')}
            </MenuItem>
          </MenuContent>
        </MenuRoot>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t('checklist.progress')}>
        <div className="h-full rounded-full transition-[width] duration-500 ease-[var(--ease-out-quint)]" style={{ width: `${pct}%`, background: pct === 100 ? 'var(--ok)' : 'var(--accent)' }} />
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={focusHandle}
        onDragEnd={(event) => {
          const move = dropped(itemIds, event)
          if (move) moveItem(move, String(event.active.id))
        }}
        accessibility={items}
      >
        <SortableContext items={itemIds} strategy={verticalListSortingStrategy}>
          <ul className="mt-2 flex flex-col">
            {cl.items.map((item) => (
              <Sortable key={item.id} id={item.id} as="li" className="group group/drag flex items-start gap-2.5 rounded-[8px] px-1 py-1 hover:bg-hover">
                {(sortable) => (
                  <>
                    <Handle sortable={sortable} label={t('checklist.moveItem', { text: item.text })} className="top-0.5 -start-8" />
                    <Checkbox
                      checked={item.done}
                      label={item.text}
                      className="mt-0.5"
                      onChange={(checked) => {
                        patchItemLocally(item.id, (i) => ({ ...i, done: checked }))
                        void run(() => patch(`/checklist-items/${item.id}`, { done: checked }))
                      }}
                    />
                    <EditableText
                      value={item.text}
                      onSave={(text) => run(() => patch(`/checklist-items/${item.id}`, { text }))}
                      className={item.done ? 'text-[13.5px] text-ink-3 line-through decoration-ink-4' : 'text-[13.5px]'}
                      label={t('checklist.item')}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        patchItemLocally(item.id, () => null)
                        void run(async () => toastTrashed(t('checklist.itemDeleted', { text: item.text }), await del<TrashedDTO>(`/checklist-items/${item.id}`)))
                      }}
                      aria-label={t('checklist.deleteItem', { text: item.text })}
                      className="ms-auto grid size-6 shrink-0 place-items-center rounded-[6px] text-ink-3 opacity-0 group-hover:opacity-100 hover:bg-press hover:text-ink focus-visible:opacity-100"
                    >
                      <X className="size-3.5" />
                    </button>
                  </>
                )}
              </Sortable>
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <AddItem onAdd={(text) => run(() => post(`/checklists/${cl.id}/items`, { text }))} />
    </>
  )
}

function AddItem({ onAdd }: { onAdd: (text: string) => Promise<void> }) {
  const { t } = useTranslation('boards')
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    const value = text.trim()
    if (!value) return
    setText('')
    await onAdd(value)
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-1 flex items-center gap-2 rounded-[8px] px-1 py-1 text-[13px] text-ink-3 hover:text-ink">
        <Plus className="size-4" />
        {t('checklist.addItem')}
      </button>
    )
  }
  return (
    <form onSubmit={submit} className="mt-1 flex items-center gap-2 ps-1">
      <span className="size-[18px] shrink-0 rounded-[6px] border-[1.5px] border-dashed border-line-strong" />
      <input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => !text.trim() && setOpen(false)}
        onKeyDown={(e) => e.key === 'Escape' && !isConverting(e) && setOpen(false)}
        placeholder={t('checklist.newItemPlaceholder')}
        aria-label={t('checklist.newItem')}
        maxLength={500}
        className="h-8 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-ink-3"
      />
    </form>
  )
}

export function EditableText({ value, onSave, className, label }: { value: string; onSave: (v: string) => Promise<unknown>; className?: string; label: string }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const commit = () => {
    setEditing(false)
    const next = draft.trim()
    if (next && next !== value) void onSave(next)
    else setDraft(value)
  }
  if (editing) {
    return (
      <input
        autoFocus
        dir="auto"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (isConverting(e)) return
          if (e.key === 'Enter') commit()
          if (e.key === 'Escape') {
            setDraft(value)
            setEditing(false)
          }
        }}
        aria-label={label}
        className={`min-w-0 flex-1 rounded-[6px] bg-surface px-1 outline-none ring-1 ring-accent ${className ?? ''}`}
      />
    )
  }
  return (
    <button
      type="button"
      dir="auto"
      onClick={() => {
        setDraft(value)
        setEditing(true)
      }}
      className={`min-w-0 flex-1 cursor-text text-start [overflow-wrap:anywhere] ${className ?? ''}`}
    >
      {value}
    </button>
  )
}
