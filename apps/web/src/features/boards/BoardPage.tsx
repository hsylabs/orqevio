import { type BoardDTO, type CardSummaryDTO, type ColumnDTO, type LabelDTO, MAX_COLUMNS, type TrashedDTO } from '@orqevio/shared'
import {
  type Announcements,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  type DroppableContainer,
  MeasuringStrategy,
  getFirstCollision,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  type UniqueIdentifier,
  closestCenter,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, horizontalListSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { Archive, Ellipsis, FolderInput, ListFilter, Pencil, Plus, SquareKanban, Tag, Trash, X } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirm'
import { EmptyState } from '../../components/ui/EmptyState'
import { MenuContent, MenuItem, MenuRoot, MenuSeparator, MenuTrigger } from '../../components/ui/Menu'
import { Popover } from '../../components/ui/Popover'
import { del, errorMessage, patch, post } from '../../lib/api'
import { cn } from '../../lib/cn'
import { dueState } from '../../lib/format'
import { keys, queryClient, useBoard } from '../../lib/queries'
import { PageHeader } from '../shell/PageHeader'
import { useStructureActions } from '../shell/actions'
import { NotFound } from '../shell/States'
import { useWorkspace } from '../shell/workspace'
import { ArchivedPanel } from './ArchivedPanel'
import { BoardLabelsDialog } from './BoardLabels'
import { MoveBoardDialog } from './MoveBoardDialog'
import { BoardColumn } from './BoardColumn'
import { CardView } from './CardItem'
import { CardSheet } from './CardSheet'
import { withNewCard } from './board-cache'
import { toastTrashed, trashNote } from '../../lib/trash'
import { isConverting } from '../../lib/ime'

type DueFilter = 'all' | 'overdue' | 'week' | 'none'
interface Filter {
  text: string
  labels: string[]
  due: DueFilter
  /** Cards ticked off left out; all cards show until asked. */
  hideCompleted: boolean
}
const NO_FILTER: Filter = { text: '', labels: [], due: 'all', hideCompleted: false }

type DragMessage = 'picked' | 'over' | 'outside' | 'dropped' | 'droppedOutside' | 'cancelled'

/** The column level with a point across the board: the one it is over, else the nearest. */
function columnAt(x: number, containers: DroppableContainer[], rects: Parameters<CollisionDetection>[0]['droppableRects']) {
  let nearest: UniqueIdentifier | null = null
  let distance = Infinity
  for (const container of containers) {
    if (container.data.current?.type !== 'column') continue
    const rect = rects.get(container.id)
    if (!rect) continue
    const away = Math.max(rect.left - x, x - rect.right, 0)
    if (away < distance) {
      nearest = container.id
      distance = away
    }
  }
  return nearest
}

const announcementsFor = (say: (id: string | number, message: DragMessage) => string | undefined): Announcements => ({
  onDragStart: ({ active }) => say(active.id, 'picked'),
  onDragOver: ({ active, over }) => say(active.id, over ? 'over' : 'outside'),
  onDragEnd: ({ active, over }) => say(active.id, over ? 'dropped' : 'droppedOutside'),
  onDragCancel: ({ active }) => say(active.id, 'cancelled'),
})

/**
 * A board, made anew for each board: what was set on another one (a filter by its labels, its
 * archived cards shown) does not carry over, and a sheet open on arrival takes the focus as any
 * sheet opened does (after a card moved to it, say).
 */
export function BoardRoute() {
  const { boardId = '' } = useParams()
  return <BoardPage key={boardId} />
}

export function BoardPage() {
  const { t } = useTranslation('boards')
  const { boardId = '' } = useParams()
  const { workspaceId } = useWorkspace()
  const board = useBoard(boardId)
  const [params, setParams] = useSearchParams()
  const openCardId = params.get('card')
  const navigate = useNavigate()
  const confirm = useConfirm()
  const actions = useStructureActions(workspaceId)
  const [archivedOpen, setArchivedOpen] = useState(false)
  const [labelsOpen, setLabelsOpen] = useState(false)
  const [moving, setMoving] = useState(false)
  const [filter, setFilter] = useState<Filter>(NO_FILTER)

  const data = board.data
  const [columnOrder, setColumnOrder] = useState<string[]>([])
  const [items, setItems] = useState<Record<string, string[]>>({})
  const [active, setActive] = useState<{ id: string; type: 'card' | 'column' } | null>(null)
  const dragging = useRef(false)
  const pending = useRef(0)
  const snapshot = useRef<{ columnOrder: string[]; items: Record<string, string[]> } | null>(null)

  // Mirror server order into local state unless a drag or a move is in flight.
  useEffect(() => {
    if (!data || dragging.current || pending.current > 0) return
    setColumnOrder(data.columns.map((c) => c.id))
    const next: Record<string, string[]> = {}
    for (const c of data.columns) next[c.id] = []
    for (const card of data.cards) next[card.columnId]?.push(card.id)
    setItems(next)
  }, [data])

  const cardsById = useMemo(() => new Map((data?.cards ?? []).map((c) => [c.id, c])), [data])
  const columnsById = useMemo(() => new Map((data?.columns ?? []).map((c) => [c.id, c])), [data])
  const labelsById = useMemo(() => new Map((data?.labels ?? []).map((l) => [l.id, l])), [data])

  // Hiding the cards ticked off still lets the rest move: a card goes where it is dropped among those
  // shown, the hidden ones keeping their places. A search, labels or a date narrow the board too much.
  const narrowing = filter.text.trim() !== '' || filter.labels.length > 0 || filter.due !== 'all'
  const filtering = narrowing || filter.hideCompleted
  const matches = useCallback(
    (card: CardSummaryDTO) => {
      if (filter.hideCompleted && card.completed) return false
      if (filter.text.trim() && !card.title.toLowerCase().includes(filter.text.trim().toLowerCase())) return false
      if (filter.labels.length && !filter.labels.some((l) => card.labelIds.includes(l))) return false
      if (filter.due === 'none' && card.dueAt) return false
      // A card ticked off is not late.
      if (filter.due === 'overdue' && (!card.dueAt || card.completed || dueState(card.dueAt) !== 'overdue')) return false
      if (filter.due === 'week') {
        if (!card.dueAt || card.completed) return false
        const days = (new Date(card.dueAt).getTime() - Date.now()) / 86_400_000
        if (days > 7) return false
      }
      return true
    },
    [filter],
  )

  // Keyboard dragging: ←/→ jump to the neighbouring column, ↑/↓ reorder within it.
  const itemsRef = useRef(items)
  itemsRef.current = items
  const orderRef = useRef(columnOrder)
  orderRef.current = columnOrder
  // Column the keyboard-dragged item is heading to; updated synchronously so rapid key presses stay correct.
  const keyboardColumn = useRef<string | null>(null)
  const coordinateGetter = useCallback<KeyboardCoordinateGetter>((event, args) => {
    const { active, droppableRects, droppableContainers } = args.context
    if (active && (event.code === 'ArrowRight' || event.code === 'ArrowLeft')) {
      event.preventDefault()
      const order = orderRef.current
      const isColumn = active.data.current?.type === 'column'
      const activeId = String(active.id)
      const current = keyboardColumn.current ?? (isColumn ? activeId : order.find((col) => itemsRef.current[col]?.includes(activeId)) ?? null)
      const target = current ? order[order.indexOf(current) + (event.code === 'ArrowRight' ? 1 : -1)] : undefined
      // Rects may not be measured yet right after lifting; fall back to the DOM node.
      const rect = target ? (droppableRects.get(target) ?? droppableContainers.get(target)?.node.current?.getBoundingClientRect()) : undefined
      if (!target || !rect) return args.currentCoordinates
      keyboardColumn.current = target
      return isColumn ? { x: rect.left, y: rect.top } : { x: rect.left + 8, y: rect.top + 52 }
    }
    return sortableKeyboardCoordinates(event, args)
  }, [])

  const sensors = useSensors(
    // A mouse drags at once; a finger after resting a moment on the card, so that a swipe still
    // scrolls the board (a pointer sensor loses the drag to the scroll: the browser cancels it).
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter, keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] } }),
  )

  const findColumn = useCallback(
    (id: string) => (id in items ? id : Object.keys(items).find((col) => items[col]!.includes(id))),
    [items],
  )

  // Collision strategy for multiple sortable containers (after dnd-kit's reference example). The
  // keyboard has no pointer, so the dragged card's own box says where it is, and the last target is
  // kept while layouts settle.
  const lastOverId = useRef<string | null>(null)
  const recentlyMoved = useRef(false)
  const collision: CollisionDetection = useCallback((args) => {
    if (args.active.data.current?.type === 'column') {
      return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => c.data.current?.type === 'column') })
    }
    const cardsOf = (column: UniqueIdentifier) => {
      const ids = itemsRef.current[String(column)]
      return args.droppableContainers.filter((c) => c.id !== column && ids?.includes(String(c.id)))
    }
    // A mouse or a finger names the column by where it is across the board, never by how far down:
    // a card changes the height of the column it enters and of the one it leaves, and a choice that
    // depends on height can send it straight back, over and over, until React gives up (#185).
    const pointer = args.pointerCoordinates
    if (pointer) {
      const column = columnAt(pointer.x, args.droppableContainers, args.droppableRects)
      if (column != null) {
        const cards = cardsOf(column)
        const over = pointerWithin({ ...args, droppableContainers: cards })[0] ?? closestCenter({ ...args, droppableContainers: cards })[0]
        return [{ id: over?.id ?? column }]
      }
    }
    let overId = getFirstCollision(rectIntersection(args), 'id')
    if (overId != null) {
      if (itemsRef.current[String(overId)]) overId = closestCenter({ ...args, droppableContainers: cardsOf(overId) })[0]?.id ?? overId
      lastOverId.current = String(overId)
      return [{ id: overId }]
    }
    if (recentlyMoved.current) lastOverId.current = String(args.active.id)
    return lastOverId.current ? [{ id: lastOverId.current }] : []
  }, [])

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      recentlyMoved.current = false
    })
    return () => cancelAnimationFrame(frame)
  }, [items])

  /** What a screen reader hears while dragging: the item, and where it is now. */
  const say = (id: string | number, message: DragMessage) => {
    const key = String(id)
    const order = orderRef.current
    const column = columnsById.get(key)
    if (column) return t(`drag.column.${message}`, { title: column.name, position: order.indexOf(key) + 1, total: order.length })
    const card = cardsById.get(key)
    if (!card) return undefined
    const col = order.find((c) => itemsRef.current[c]?.includes(key))
    const list = col ? itemsRef.current[col]! : []
    return t(`drag.card.${message}`, { title: card.title, column: columnsById.get(col ?? '')?.name ?? '', position: list.indexOf(key) + 1, total: list.length })
  }

  function onDragStart({ active: a }: DragStartEvent) {
    dragging.current = true
    keyboardColumn.current = null
    snapshot.current = { columnOrder, items }
    setActive({ id: String(a.id), type: a.data.current?.type === 'column' ? 'column' : 'card' })
  }

  function onDragOver({ active: a, over }: DragOverEvent) {
    if (!over || a.data.current?.type !== 'card') return
    const activeId = String(a.id)
    const overId = String(over.id)
    // Resolve containers from the latest state inside the updater: handlers can run
    // with a stale closure, and recomputing here keeps the update idempotent.
    setItems((prev) => {
      const locate = (id: string) => (id in prev ? id : Object.keys(prev).find((col) => prev[col]!.includes(id)))
      const from = locate(activeId)
      const to = locate(overId)
      if (!from || !to || from === to) return prev
      const target = prev[to]!.filter((id) => id !== activeId)
      const overIndex = target.indexOf(overId)
      const below = a.rect.current.translated && over.rect ? a.rect.current.translated.top > over.rect.top + over.rect.height / 2 : false
      const index = overId in prev ? target.length : overIndex >= 0 ? overIndex + (below ? 1 : 0) : target.length
      const next = {
        ...prev,
        [from]: prev[from]!.filter((id) => id !== activeId),
        [to]: [...target.slice(0, index), activeId, ...target.slice(index)],
      }
      itemsRef.current = next
      recentlyMoved.current = true
      return next
    })
  }

  async function persist(fn: () => Promise<unknown>) {
    pending.current++
    try {
      await fn()
    } catch (error) {
      toast.error(errorMessage(error))
      if (snapshot.current) {
        setColumnOrder(snapshot.current.columnOrder)
        setItems(snapshot.current.items)
      }
    } finally {
      pending.current--
      if (pending.current === 0) void queryClient.invalidateQueries({ queryKey: keys.board(boardId) })
    }
  }

  function onDragEnd({ active: a, over }: DragEndEvent) {
    dragging.current = false
    keyboardColumn.current = null
    setActive(null)
    if (!over || !data) return
    const activeId = String(a.id)
    const overId = String(over.id)

    if (a.data.current?.type === 'column') {
      const overColumn = findColumn(overId) ?? overId
      const from = columnOrder.indexOf(activeId)
      const to = columnOrder.indexOf(overColumn)
      if (from < 0 || to < 0 || from === to) return
      setColumnOrder(arrayMove(columnOrder, from, to))
      void persist(() => patch(`/columns/${activeId}`, { index: to }))
      return
    }

    const latest = itemsRef.current
    const column = activeId in latest ? undefined : Object.keys(latest).find((col) => latest[col]!.includes(activeId))
    if (!column) return
    let list = latest[column]!
    const oldIndex = list.indexOf(activeId)
    const overIndex = list.indexOf(overId)
    if (overIndex >= 0 && overIndex !== oldIndex) {
      list = arrayMove(list, oldIndex, overIndex)
      const moved = list
      setItems((prev) => ({ ...prev, [column]: moved }))
    }
    const index = list.indexOf(activeId)
    const original = data.cards.find((c) => c.id === activeId)
    const originalIndex = data.cards.filter((c) => c.columnId === original?.columnId).findIndex((c) => c.id === activeId)
    if (original?.columnId === column && originalIndex === index) return
    void persist(() => post(`/cards/${activeId}/move`, { columnId: column, index }))
  }

  function onDragCancel() {
    dragging.current = false
    keyboardColumn.current = null
    setActive(null)
    if (snapshot.current) {
      setColumnOrder(snapshot.current.columnOrder)
      setItems(snapshot.current.items)
    }
  }

  const openCard = useCallback(
    (id: string) => {
      setParams((p) => {
        p.set('card', id)
        return p
      })
    },
    [setParams],
  )

  async function addCard(columnId: string, title: string) {
    try {
      const card = await post<CardSummaryDTO>(`/columns/${columnId}/cards`, { title })
      queryClient.setQueryData<BoardDTO>(keys.board(boardId), (prev) => (prev ? withNewCard(prev, card) : prev))
      void queryClient.invalidateQueries({ queryKey: keys.overview(workspaceId) })
    } catch (error) {
      toast.error(errorMessage(error))
      throw error
    }
  }

  async function renameColumn(columnId: string, name: string) {
    try {
      await patch(`/columns/${columnId}`, { name })
      await queryClient.invalidateQueries({ queryKey: keys.board(boardId) })
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  /**
   * Says how many cards go with the column: every open card, whatever the filter shows,
   * and its archived cards, which are not on the board but are deleted too.
   */
  async function deleteColumn(column: ColumnDTO) {
    const open = (items[column.id] ?? []).length
    const archived = columnsById.get(column.id)?.archivedCards ?? 0
    const parts = [open ? t('column.deleteConfirm.withCards', { count: open }) : '', archived ? t('column.deleteConfirm.withArchived', { count: archived }) : '']
    const ok = await confirm({
      title: t('column.deleteConfirm.title', { name: column.name }),
      description: [...(open || archived ? parts.filter(Boolean) : [t('column.deleteConfirm.empty')]), trashNote()].join(' '),
      confirmLabel: t('column.delete'),
      danger: true,
    })
    if (!ok) return
    try {
      const trashed = await del<TrashedDTO>(`/columns/${column.id}`)
      await queryClient.invalidateQueries({ queryKey: keys.board(boardId) })
      toastTrashed(t('column.deleted', { name: column.name }), trashed)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  async function renameBoard() {
    if (data) await actions.renameBoard({ id: boardId, name: data.name })
  }

  if (board.isError) return <NotFound />

  const activeCard = active?.type === 'card' ? cardsById.get(active.id) : undefined
  const activeColumn = active?.type === 'column' ? columnsById.get(active.id) : undefined

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* The board's name as its heading, for screen readers; on screen it is in the path. */}
      {data && <h1 className="sr-only">{data.name}</h1>}
      <PageHeader
        crumbs={
          data
            ? [
                { label: data.project.name, to: `/w/${workspaceId}/p/${data.project.id}` },
                { label: data.name },
              ]
            : [{ label: '…' }]
        }
        actions={
          data && (
            <>
              <FilterPopover filter={filter} onChange={setFilter} labels={data.labels} />
              <Button variant="ghost" size="sm" icon={<Archive />} onClick={() => setArchivedOpen(true)}>
                <span className="max-sm:sr-only">{t('board.archived')}</span>
              </Button>
              <MenuRoot>
                <MenuTrigger asChild>
                  <Button variant="ghost" size="sm" iconOnly icon={<Ellipsis />} aria-label={t('board.actions')} />
                </MenuTrigger>
                <MenuContent>
                  <MenuItem icon={<Pencil />} onSelect={renameBoard}>
                    {t('board.rename')}
                  </MenuItem>
                  <MenuItem icon={<Tag />} onSelect={() => setLabelsOpen(true)}>
                    {t('labels.manage')}
                  </MenuItem>
                  <MenuItem icon={<FolderInput />} onSelect={() => setMoving(true)}>
                    {t('toProject.menu')}
                  </MenuItem>
                  <MenuSeparator />
                  <MenuItem
                    icon={<Trash />}
                    danger
                    onSelect={async () => {
                      await actions.deleteBoard(data, () => navigate(`/w/${workspaceId}/p/${data.projectId}`))
                    }}
                  >
                    {t('board.delete')}
                  </MenuItem>
                </MenuContent>
              </MenuRoot>
            </>
          )
        }
      />

      {!data ? (
        <div className="flex gap-3 p-5" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-[60vh] w-[288px] rounded-[14px]" />
          ))}
        </div>
      ) : data.columns.length === 0 ? (
        <EmptyState icon={<SquareKanban />} title={t('board.empty.title')} action={<AddColumn boardId={boardId} />}>
          {t('board.empty.body')}
        </EmptyState>
      ) : (
        <div className="relative min-h-0 flex-1">
          {filtering && (
            <div className="animate-pop absolute top-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-line bg-surface py-1 pr-1 pl-3 text-[12px] text-ink-2 shadow-md">
              {t('board.filterActive')}
              <button type="button" onClick={() => setFilter(NO_FILTER)} className="grid size-5 place-items-center rounded-full hover:bg-hover" aria-label={t('board.removeFilter')}>
                <X className="size-3" />
              </button>
            </div>
          )}
          <DndContext
            sensors={sensors}
            collisionDetection={collision}
            onDragStart={onDragStart}
            onDragOver={onDragOver}
            onDragEnd={onDragEnd}
            onDragCancel={onDragCancel}
            measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
            accessibility={{
              announcements: announcementsFor(say),
              screenReaderInstructions: { draggable: t('drag.instructions') },
            }}
          >
            <div className="flex h-full items-start gap-3 overflow-x-auto overflow-y-hidden px-4 pt-4 pb-6 sm:px-5" role="region" aria-label={t('board.region', { name: data.name })}>
              <SortableContext items={columnOrder} strategy={horizontalListSortingStrategy}>
                {columnOrder.map((id) => {
                  const column = columnsById.get(id)
                  if (!column) return null
                  const cards = (items[id] ?? []).map((cid) => cardsById.get(cid)).filter((c): c is CardSummaryDTO => Boolean(c))
                  return (
                    <BoardColumn
                      key={id}
                      column={column}
                      cards={filtering ? cards.filter(matches) : cards}
                      labels={labelsById}
                      dragDisabled={narrowing}
                      filtered={filtering}
                      onOpenCard={openCard}
                      onAddCard={addCard}
                      onRename={renameColumn}
                      onDelete={deleteColumn}
                    />
                  )
                })}
              </SortableContext>
              {data.columns.length < MAX_COLUMNS && <AddColumn boardId={boardId} />}
            </div>
            <DragOverlay dropAnimation={{ duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
              {activeCard ? (
                <div className="w-[272px]">
                  <CardView card={activeCard} labels={labelsById} overlay />
                </div>
              ) : activeColumn ? (
                <div className="flex h-24 w-[288px] rotate-[-1.5deg] items-start rounded-[14px] bg-sunken p-3 shadow-lg ring-1 ring-line-strong">
                  <span className="text-[13px] font-semibold">{activeColumn.name}</span>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </div>
      )}

      {data && (
        <>
          <CardSheet
            cardId={openCardId}
            board={data}
            onClose={() =>
              setParams((p) => {
                p.delete('card')
                return p
              })
            }
          />
          <ArchivedPanel open={archivedOpen} onOpenChange={setArchivedOpen} board={data} onOpenCard={openCard} />
          <BoardLabelsDialog open={labelsOpen} onOpenChange={setLabelsOpen} board={data} />
          {moving && <MoveBoardDialog open={moving} onOpenChange={setMoving} board={data} />}
        </>
      )}
    </div>
  )
}

function AddColumn({ boardId }: { boardId: string }) {
  const { t } = useTranslation(['boards', 'common'])
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    try {
      await post(`/boards/${boardId}/columns`, { name: name.trim() })
      await queryClient.invalidateQueries({ queryKey: keys.board(boardId) })
      setName('')
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }
  return open ? (
    <form onSubmit={submit} className="animate-pop w-[288px] shrink-0 rounded-[14px] bg-sunken p-2 shadow-[inset_0_0_0_1px_var(--line)]">
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && !isConverting(e) && setOpen(false)}
        onBlur={() => !name.trim() && setOpen(false)}
        placeholder={t('column.name')}
        aria-label={t('column.name')}
        maxLength={60}
        className="field h-9"
      />
      <div className="mt-2 flex justify-end gap-1.5">
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          {t('common:actions.cancel')}
        </Button>
        <Button size="sm" variant="primary" type="submit" disabled={!name.trim()}>
          {t('column.add')}
        </Button>
      </div>
    </form>
  ) : (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="flex h-11 w-[288px] shrink-0 items-center gap-2 rounded-[14px] border border-dashed border-line-strong px-3.5 text-[13px] text-ink-3 transition-colors hover:border-ink-3 hover:bg-hover hover:text-ink"
    >
      <Plus className="size-[15px]" />
      {t('column.add')}
    </button>
  )
}

function FilterPopover({ filter, onChange, labels }: { filter: Filter; onChange: (f: Filter) => void; labels: LabelDTO[] }) {
  const { t } = useTranslation('boards')
  const count = (filter.text.trim() ? 1 : 0) + filter.labels.length + (filter.due !== 'all' ? 1 : 0) + (filter.hideCompleted ? 1 : 0)
  const dues: DueFilter[] = ['all', 'overdue', 'week', 'none']
  return (
    <Popover
      align="end"
      className="w-[300px] p-3"
      trigger={
        <Button variant={count ? 'secondary' : 'ghost'} size="sm" icon={<ListFilter />}>
          <span className="max-sm:sr-only">{t('filter.button')}</span>
          {count > 0 && <span className="grid size-4.5 place-items-center rounded-full bg-ink font-mono text-[10px] text-sheet">{count}</span>}
        </Button>
      }
    >
      <input
        value={filter.text}
        onChange={(e) => onChange({ ...filter, text: e.target.value })}
        placeholder={t('filter.search')}
        aria-label={t('filter.searchLabel')}
        className="field h-8.5"
        autoFocus
      />
      <button
        type="button"
        role="switch"
        aria-checked={filter.hideCompleted}
        onClick={() => onChange({ ...filter, hideCompleted: !filter.hideCompleted })}
        className="mt-3 flex w-full items-center justify-between gap-3 rounded-[8px] text-left text-[12.5px] font-medium text-ink-2 hover:text-ink"
      >
        {t('filter.hideCompleted')}
        <span className={cn('relative h-4.5 w-8 shrink-0 rounded-full transition-colors', filter.hideCompleted ? 'bg-ink' : 'bg-ink-4')}>
          <span className={cn('absolute top-0.5 left-0.5 size-3.5 rounded-full bg-sheet shadow-sm transition-transform', filter.hideCompleted && 'translate-x-3.5')} />
        </span>
      </button>
      <p className="mt-3 mb-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">{t('filter.due')}</p>
      <div className="flex flex-wrap gap-1">
        {dues.map((due) => (
          <button
            key={due}
            type="button"
            onClick={() => onChange({ ...filter, due })}
            aria-pressed={filter.due === due}
            className={cn('h-7 rounded-full px-2.5 text-[12px] font-medium transition-colors', filter.due === due ? 'bg-ink text-sheet' : 'bg-sunken text-ink-2 hover:text-ink')}
          >
            {t(`filter.dues.${due}`)}
          </button>
        ))}
      </div>
      {labels.length > 0 && (
        <>
          <p className="mt-3 mb-1.5 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">{t('filter.labels')}</p>
          <div className="flex flex-wrap gap-1">
            {labels.map((l) => {
              const on = filter.labels.includes(l.id)
              return (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onChange({ ...filter, labels: on ? filter.labels.filter((x) => x !== l.id) : [...filter.labels, l.id] })}
                  className={cn('label-chip transition-[box-shadow]', `c-${l.color}`, on && 'ring-2 ring-[var(--c)]')}
                >
                  {l.name || t('labels.unnamed')}
                </button>
              )
            })}
          </div>
        </>
      )}
      {count > 0 && (
        <button type="button" onClick={() => onChange(NO_FILTER)} className="mt-3 text-[12px] font-medium text-ink-3 hover:text-ink">
          {t('filter.clear')}
        </button>
      )}
    </Popover>
  )
}
