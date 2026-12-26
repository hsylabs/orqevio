import type { OverviewDTO, PageNodeDTO, ProjectTreeDTO } from '@orqevio/shared'
import {
  type Announcements,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { type ReactNode, createContext, useContext, useRef, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { errorMessage, patch, post } from '../../lib/api'
import { readingSign } from '../../lib/direction'
import { keys, queryClient } from '../../lib/queries'
import { localPref, setLocalPref } from '../../lib/theme'

// The sidebar's projects, each project's boards and its pages are put in order by dragging their
// row: with a mouse, a finger resting a moment on it, or the keyboard (space, arrows, space). A
// page also goes in or out a level: dragged right, under the page above it; left, out of its
// parent; with the keyboard, the right and left arrows.

type Kind = 'project' | 'board' | 'page'
interface Row {
  kind: Kind
  id: string
  projectId: string
  /** For a project: which of the sidebar's two lists it is in. */
  documentation?: boolean
}

/** How far a page is dragged sideways to go in or out one level. */
const LEVEL = 16

// ── Which rows are open ───────────────────────────────────────────────
// Kept in this browser, and shared: the drag needs to know which pages show.
const listeners = new Set<() => void>()
let expanded = localPref<Record<string, boolean>>('expanded', {})
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export function setExpanded(id: string, open: boolean) {
  // On top of what other tabs kept meanwhile.
  expanded = { ...localPref<Record<string, boolean>>('expanded', {}), [id]: open }
  setLocalPref('expanded', expanded)
  for (const fn of listeners) fn()
}
/** Whether a project or a page shows what it holds: `initial` until it is opened or closed. */
export function useExpanded(id: string, initial: boolean) {
  const all = useSyncExternalStore(subscribe, () => expanded)
  const open = all[id] ?? initial
  return [open, (value?: boolean) => setExpanded(id, value ?? !open)] as const
}
function useAllExpanded() {
  return useSyncExternalStore(subscribe, () => expanded)
}

// ── Pages as the sidebar shows them ───────────────────────────────────
interface Flat {
  id: string
  parentId: string | null
  depth: number
}
/** A project's pages that show, top to bottom, each with how deep it is; `without`'s inside left out. */
function flatten(pages: PageNodeDTO[], open: Record<string, boolean>, without?: string): Flat[] {
  const out: Flat[] = []
  const walk = (parentId: string | null, depth: number) => {
    for (const page of pages) {
      if (page.parentId !== parentId) continue
      out.push({ id: page.id, parentId, depth })
      if (page.id !== without && (open[page.id] ?? false)) walk(page.id, depth + 1)
    }
  }
  walk(null, 0)
  return out
}

/**
 * Where a page dragged over `overId` goes: after it in the list, at the depth its sideways drag
 * asks for, within what the pages around allow (one level under the page above at most, and no
 * shallower than the page below). Its parent follows from that.
 */
function project(items: Flat[], activeId: string, overId: string, offset: number) {
  const from = items.findIndex((i) => i.id === activeId)
  const to = items.findIndex((i) => i.id === overId)
  if (from < 0 || to < 0) return null
  const moved = arrayMove(items, from, to)
  const before = moved[to - 1]
  const after = moved[to + 1]
  const wanted = items[from]!.depth + Math.round((offset * readingSign()) / LEVEL)
  const depth = Math.min(Math.max(wanted, after ? after.depth : 0), before ? before.depth + 1 : 0)
  const parentId = (() => {
    if (depth === 0 || !before) return null
    if (depth === before.depth) return before.parentId
    if (depth > before.depth) return before.id
    return (
      moved
        .slice(0, to)
        .reverse()
        .find((i) => i.depth === depth)?.parentId ?? null
    )
  })()
  // Its place among its new siblings, as they would be then.
  const siblings = moved.filter((i, at) => (at === to ? parentId : i.parentId) === parentId && (at === to || i.id !== activeId))
  return { depth, parentId, index: siblings.findIndex((i) => i.id === activeId) }
}

// ── What is dragged ───────────────────────────────────────────────────
interface Dragging extends Row {
  /** For a page: the pages that show while it is dragged (its own inside left out), and where it would go. */
  pages?: Flat[]
  goes?: { depth: number; parentId: string | null; index: number } | null
}
const DragContext = createContext<Dragging | null>(null)
export const useDragging = () => useContext(DragContext)

/**
 * A row of the sidebar that can be dragged. Only rows of its kind, in its project for boards and
 * pages, are where it can go: the others aren't, for the pointer nor the keyboard.
 */
export function useSidebarSortable(row: Row) {
  const dragging = useDragging()
  const elsewhere = dragging !== null && !same(dragging, row)
  return useSortable({ id: row.id, data: row, disabled: { droppable: elsewhere } })
}

/** The rows of one kind, in a project or the workspace, in the order they show. */
export function SidebarList({ ids, children }: { ids: string[]; children: ReactNode }) {
  return (
    <SortableContext items={ids} strategy={verticalListSortingStrategy}>
      {children}
    </SortableContext>
  )
}

/** A project's pages that show, in their order while one of them is dragged. */
export function useShownPages(project: ProjectTreeDTO) {
  const open = useAllExpanded()
  const dragging = useDragging()
  return dragging?.kind === 'page' && dragging.projectId === project.id && dragging.pages ? dragging.pages.map((p) => p.id) : flatten(project.pages, open).map((p) => p.id)
}

const same = (a: unknown, b: Row) => {
  const row = a as Row | undefined
  return row?.kind === b.kind && (b.kind === 'project' ? row.documentation === b.documentation : row.projectId === b.projectId)
}

/** The sidebar's drag: what moves where, said to screen readers, saved, and undone from a toast. */
export function SidebarOrder({ workspaceId, overview, children }: { workspaceId: string; overview: OverviewDTO; children: ReactNode }) {
  const { t } = useTranslation(['shell', 'boards', 'common'])
  const [dragging, setState] = useState<Dragging | null>(null)
  // What is said and saved reads it at once, not as the next render has it.
  const latest = useRef<Dragging | null>(null)
  // The last one dragged: dropped or cancelled, it is said once it is no longer dragged.
  const last = useRef<Dragging | null>(null)
  const setDragging = (next: Dragging | null) => {
    latest.current = next
    if (next) last.current = next
    setState(next)
  }
  const byKeyboard = useRef(false)

  const projectOf = (id: string) => overview.projects.find((p) => p.id === id)
  const nameOf = (row: Row) => {
    const project = projectOf(row.projectId)
    if (row.kind === 'project') return project?.name ?? ''
    if (row.kind === 'board') return project?.boards.find((b) => b.id === row.id)?.name ?? ''
    return project?.pages.find((p) => p.id === row.id)?.title || t('common:untitled')
  }

  /** The projects of the list `row` is in, in the order they show. */
  const projectsBeside = (row: Row) => overview.projects.filter((p) => p.documentation === row.documentation).map((p) => p.id)

  const coordinates: KeyboardCoordinateGetter = (event, args) => {
    const { active, over, collisionRect, droppableRects } = args.context
    const kind = (active?.data.current as Row | undefined)?.kind
    // Sideways, a page goes in or out one level.
    if (kind === 'page' && (event.code === 'ArrowRight' || event.code === 'ArrowLeft')) {
      event.preventDefault()
      return { x: args.currentCoordinates.x + (event.code === 'ArrowRight' ? LEVEL : -LEVEL), y: args.currentCoordinates.y }
    }
    // A project goes to the next one up or down, whatever each holds open: centred on it.
    if (kind === 'project' && active && collisionRect && (event.code === 'ArrowDown' || event.code === 'ArrowUp')) {
      event.preventDefault()
      const ids = projectsBeside(active.data.current as Row)
      const at = ids.indexOf(String(over?.id ?? active.id))
      const next = ids[Math.min(Math.max(at + (event.code === 'ArrowDown' ? 1 : -1), 0), ids.length - 1)]
      const rect = next ? droppableRects.get(next) : undefined
      return rect ? { x: args.currentCoordinates.x, y: rect.top + rect.height / 2 - collisionRect.height / 2 } : undefined
    }
    const moved = sortableKeyboardCoordinates(event, args)
    // Up or down, a page keeps the level it was taken to.
    return moved && kind === 'page' ? { x: args.currentCoordinates.x, y: moved.y } : moved
  }
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: coordinates, keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] } }),
  )
  const collision: CollisionDetection = (args) => {
    const row = args.active.data.current as Row
    const droppableContainers = args.droppableContainers.filter((c) => same(c.data.current, row))
    // Sideways, a page only goes in or out a level: which row it is over is read where it started.
    const initial = args.active.rect.current.initial
    const collisionRect = row.kind === 'page' && initial ? { ...args.collisionRect, left: initial.left, right: initial.left + args.collisionRect.width } : args.collisionRect
    return closestCenter({ ...args, collisionRect, droppableContainers })
  }

  /** The rows of `row`'s kind, in its project or the workspace, in the order they show. */
  const listOf = (row: Row): string[] => {
    if (row.kind === 'project') return projectsBeside(row)
    if (row.kind === 'board') return projectOf(row.projectId)?.boards.map((b) => b.id) ?? []
    return (latest.current?.pages ?? []).map((p) => p.id)
  }

  const say = (id: string | number, message: 'at' | 'dropped' | 'cancelled', overId?: string | number) => {
    const row = message === 'at' ? latest.current : last.current
    if (!row || row.id !== String(id)) return undefined
    const name = nameOf(row)
    if (message !== 'at') return t(`order.${message}`, { name })
    const list = listOf(row)
    if (row.kind !== 'page' || !row.goes) {
      const at = list.indexOf(String(overId ?? id))
      return t('order.at', { name, position: (at < 0 ? list.indexOf(row.id) : at) + 1, total: list.length })
    }
    const goes = row.goes
    // All of them, those of a closed page too.
    const siblings = (projectOf(row.projectId)?.pages ?? []).filter((p) => p.parentId === goes.parentId && p.id !== row.id).length + 1
    const where = { name, position: goes.index + 1, total: siblings }
    return goes.parentId ? t('order.atIn', { ...where, parent: nameOf({ kind: 'page', id: goes.parentId, projectId: row.projectId }) }) : t('order.atTop', where)
  }
  const announcements: Announcements = {
    onDragStart: ({ active }) => say(active.id, 'at'),
    onDragOver: ({ active, over }) => say(active.id, 'at', over?.id),
    onDragMove: ({ active, over }) => say(active.id, 'at', over?.id),
    onDragEnd: ({ active }) => say(active.id, 'dropped'),
    onDragCancel: ({ active }) => say(active.id, 'cancelled'),
  }

  function start({ active, activatorEvent }: DragStartEvent) {
    const row = active.data.current as Row
    byKeyboard.current = activatorEvent.type === 'keydown'
    const next: Dragging = { ...row }
    if (row.kind === 'page') {
      const project = projectOf(row.projectId)
      const pages = project ? flatten(project.pages, expanded, row.id) : []
      const here = pages.find((p) => p.id === row.id)
      next.pages = pages
      // Picked up, it is where it was.
      next.goes = here ? { depth: here.depth, parentId: here.parentId, index: pages.filter((p) => p.parentId === here.parentId).findIndex((p) => p.id === row.id) } : null
    }
    setDragging(next)
  }

  // On a move and on a new row under it: the move is told of the row it was over before.
  function follow({ active, over, delta }: DragMoveEvent) {
    const row = latest.current
    if (row?.kind !== 'page' || !row.pages) return
    const goes = over ? project(row.pages, String(active.id), String(over.id), delta.x) : null
    if (goes?.depth === row.goes?.depth && goes?.parentId === row.goes?.parentId && goes?.index === row.goes?.index) return
    setDragging({ ...row, goes })
  }

  /**
   * A drag with a mouse or a finger ends on the row it moved: the click that may follow (a finger's
   * comes a moment later) doesn't open it.
   */
  function swallowClick() {
    if (byKeyboard.current) return
    const stop = (e: MouseEvent) => {
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('click', stop, { capture: true, once: true })
    setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50)
  }

  /**
   * Dropped with the keyboard, the row keeps the focus where it is drawn now, even drawn anew a
   * moment later (once saved, or under a page that opens to show it). Not once the person has gone
   * on to something else: a key or the pointer, or the focus on another element.
   */
  function keepFocus(id: string) {
    if (!byKeyboard.current) return
    const until = performance.now() + 2000
    let frame = 0
    const mine = (el: EventTarget | null) => el instanceof Element && el.getAttribute('data-row') === id
    const lost = () => {
      const now = document.activeElement
      return !now || now === document.body || !now.isConnected
    }
    const refocus = () => document.querySelector<HTMLElement>(`[data-row="${id}"]`)?.focus()
    const stop = () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('pointerdown', stop, true)
      window.removeEventListener('focusin', moved, true)
    }
    // A key goes on from the row, even when it was just drawn anew and the focus lost with it.
    const key = () => {
      if (lost()) refocus()
      stop()
    }
    const moved = (event: FocusEvent) => {
      if (!mine(event.target)) stop()
    }
    const keep = () => {
      if (performance.now() > until) return stop()
      if (lost()) refocus()
      else if (!mine(document.activeElement)) return stop()
      frame = requestAnimationFrame(keep)
    }
    window.addEventListener('keydown', key, true)
    window.addEventListener('pointerdown', stop, true)
    window.addEventListener('focusin', moved, true)
    frame = requestAnimationFrame(keep)
  }

  function cancel() {
    swallowClick()
    setDragging(null)
  }

  function end(event: DragEndEvent) {
    swallowClick()
    const row = latest.current
    setDragging(null)
    if (!row || !event.over) return
    const list = listOf(row)
    if (row.kind === 'page') {
      const goes = project(row.pages ?? [], row.id, String(event.over.id), event.delta.x)
      const page = projectOf(row.projectId)?.pages.find((p) => p.id === row.id)
      if (!goes || !page) return
      const was = { parentId: page.parentId, index: (row.pages ?? []).filter((p) => p.parentId === page.parentId).findIndex((p) => p.id === row.id) }
      if (goes.parentId === was.parentId && goes.index === was.index) return
      void movePage(row, page, goes, was)
      keepFocus(row.id)
      return
    }
    // A project's place is counted among all of them, both lists, as the server holds it.
    const order = row.kind === 'project' ? overview.projects.map((p) => p.id) : list
    const from = order.indexOf(row.id)
    const to = order.indexOf(String(event.over.id))
    if (from < 0 || to < 0 || from === to) return
    void moveRow(row, from, to)
    keepFocus(row.id)
  }

  // ── Saving, at once on screen ───────────────────────────────────────
  const overviewKey = keys.overview(workspaceId)
  const change = (fn: (o: OverviewDTO) => OverviewDTO) => queryClient.setQueryData<OverviewDTO>(overviewKey, (o) => (o ? fn(o) : o))
  // The open page too: its path and its subpages, as «Move to…» does, live updates or not.
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: overviewKey }),
      queryClient.invalidateQueries({ queryKey: keys.home(workspaceId) }),
      queryClient.invalidateQueries({ queryKey: ['page'] }),
    ])

  /** A move: how the list shows it, at once, and how it is saved. */
  type Move = { show: () => void; send: () => Promise<unknown> }

  async function make({ show, send }: Move) {
    show()
    // A reading on its way holds the order of before, and would show it again: called off, which
    // puts back what it started from, so the move is shown again.
    await queryClient.cancelQueries({ queryKey: overviewKey })
    show()
    await send()
  }

  async function save(name: string, move: Move, back: Move) {
    try {
      await make(move)
      toast.success(t('order.moved', { name }), { action: { label: t('order.undo'), onClick: () => void make(back).catch((error) => toast.error(errorMessage(error))).finally(refresh) } })
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      await refresh()
    }
  }

  async function moveRow(row: Row, from: number, to: number) {
    const name = nameOf(row)
    const path = row.kind === 'project' ? `/projects/${row.id}` : `/boards/${row.id}`
    /** The row to `index`, from where it is now: the list may have changed meanwhile. */
    const put = <T extends { id: string }>(list: T[], index: number) => {
      const at = list.findIndex((x) => x.id === row.id)
      return at < 0 ? list : arrayMove(list, at, Math.min(index, list.length - 1))
    }
    const reorder = (index: number) =>
      change((o) =>
        row.kind === 'project'
          ? { ...o, projects: put(o.projects, index) }
          : { ...o, projects: o.projects.map((p) => (p.id === row.projectId ? { ...p, boards: put(p.boards, index) } : p)) },
      )
    await save(name, { show: () => reorder(to), send: () => patch(path, { index: to }) }, { show: () => reorder(from), send: () => patch(path, { index: from }) })
  }

  async function movePage(row: Row, page: PageNodeDTO, goes: { parentId: string | null; index: number }, was: { parentId: string | null; index: number }) {
    /** The page under `parentId`, at `index` among the others there: what the list shows at once. */
    const place = (parentId: string | null, index: number) =>
      change((o) => ({
        ...o,
        projects: o.projects.map((p) => {
          if (p.id !== row.projectId) return p
          const others = p.pages.filter((x) => x.id !== page.id)
          const siblings = others.filter((x) => x.parentId === parentId)
          const next = siblings[index]
          const at = next ? others.indexOf(next) : siblings.length ? others.indexOf(siblings.at(-1)!) + 1 : others.length
          return { ...p, pages: [...others.slice(0, at), { ...page, parentId }, ...others.slice(at)] }
        }),
      }))
    // Put inside a page, that page opens to show it.
    if (goes.parentId) setExpanded(goes.parentId, true)
    const to = (at: { parentId: string | null; index: number }): Move => ({
      show: () => place(at.parentId, at.index),
      send: () => post(`/pages/${page.id}/move`, { parentId: at.parentId, index: at.index }),
    })
    await save(page.title || t('common:untitled'), to(goes), to(was))
  }

  return (
    <DragContext.Provider value={dragging}>
      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        onDragStart={start}
        onDragMove={follow}
        onDragOver={follow}
        onDragEnd={end}
        onDragCancel={cancel}
        accessibility={{ announcements, screenReaderInstructions: { draggable: t('order.instructions') } }}
      >
        {children}
      </DndContext>
    </DragContext.Provider>
  )
}

/** How far a page's row is drawn sideways while dragged: where its level would put it. */
export function levelShift(from: number, to: number) {
  // As nested() in the sidebar draws them: margin, border and padding.
  const step = (depth: number) => (depth < 3 ? 18 : depth < 7 ? 6 : 0)
  let x = 0
  for (let d = Math.min(from, to); d < Math.max(from, to); d++) x += step(d)
  return (to >= from ? x : -x) * readingSign()
}
