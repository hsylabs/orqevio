import { type CSSProperties, memo, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { Avatar } from '../../components/ui/Avatar'
import { ApiError } from '../../lib/api'
import { eventSentence } from '../../lib/activity'
import { cn } from '../../lib/cn'
import { isConverting } from '../../lib/ime'
import { useMe, useOverview } from '../../lib/queries'
import { setAgentToast, useRealtime } from '../../lib/realtime'
import { applyTheme, localPref, setLocalPref, storedTheme } from '../../lib/theme'
import { CommandPalette } from './CommandPalette'
import { NewProjectDialog } from './NewProjectDialog'
import { Sidebar } from './Sidebar'
import { SidebarResizer, storedSidebarWidth } from './SidebarResizer'
import { FullScreenLoader, NotFound } from './States'
import { WorkspaceContext } from './workspace'

/** Wide enough for the side panel next to the page; narrower, it is a drawer over it (`max-[900px]` in the classes, its exact opposite). */
const DESKTOP = '(min-width: 900px)'
const isDesktop = () => typeof window !== 'undefined' && window.matchMedia(DESKTOP).matches
/** Not drawn again for each step of a drag of its edge, only when what it shows changes. */
const SidePanel = memo(Sidebar)

export function AppShell() {
  const { t } = useTranslation()
  const { wid } = useParams()
  const me = useMe()
  const overview = useOverview(wid)
  const location = useLocation()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(() => (isDesktop() ? localPref('sidebar', true) : false))
  const [sidebarWidth, setSidebarWidth] = useState(storedSidebarWidth)
  const [resizing, setResizing] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [newProject, setNewProject] = useState<'project' | 'documentation' | null>(null)
  const sidebar = useRef<HTMLDivElement>(null)

  // Live updates only for a session that is still valid and a workspace this person can open:
  // otherwise the server refuses the connection, again and again.
  const sessionEnded = me.error instanceof ApiError && me.error.status === 401
  const knownWorkspace = Boolean(wid && me.data?.workspaces.some((w) => w.id === wid))
  useRealtime(knownWorkspace ? wid : undefined, sessionEnded ? undefined : me.data?.user.id)

  useEffect(() => {
    if (wid) setLocalPref('workspace', wid)
  }, [wid])

  // The account preference wins over the local cache once known.
  useEffect(() => {
    const theme = me.data?.user.theme
    if (theme && theme !== storedTheme()) applyTheme(theme)
  }, [me.data?.user.theme])

  // Close the drawer after navigating on small screens.
  useEffect(() => {
    if (!isDesktop()) setSidebarOpen(false)
  }, [location.pathname])

  // Crossing the line: narrowing closes the drawer, as a phone opens with it closed, and widening
  // brings the side panel back as it was left on a wide window.
  useEffect(() => {
    const media = window.matchMedia(DESKTOP)
    const changed = () => {
      const open = media.matches ? localPref('sidebar', true) : false
      // Closing it makes it inert, either way: focus inside it would fall to nowhere, so it moves to the page.
      // Its edge, which goes with it, counts as inside.
      if (!open && sidebar.current?.parentElement?.contains(document.activeElement)) document.getElementById('main')?.focus({ preventScroll: true })
      setSidebarOpen(open)
    }
    media.addEventListener('change', changed)
    return () => media.removeEventListener('change', changed)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      // Not the Escape that cancels a drag in the sidebar (taken, so prevented).
      if (e.key === 'Escape' && !isConverting(e) && !isDesktop() && !e.defaultPrevented) {
        setSidebarOpen(false)
      }
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      } else if (mod && e.key === '\\') {
        e.preventDefault()
        setSidebarOpen((o) => {
          if (isDesktop()) setLocalPref('sidebar', !o)
          return !o
        })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    setAgentToast((event) => {
      toast(eventSentence(event), {
        id: `agent-${event.actor.id}`,
        icon: <Avatar name={event.actor.name} kind="agent" size={22} />,
        duration: 3500,
        action:
          event.cardId && event.action !== 'card.archived'
            ? { label: t('actions.view'), onClick: () => navigate(`/card/${event.cardId}`) }
            : event.pageId
              ? { label: t('actions.view'), onClick: () => navigate(`/w/${wid}/d/${event.pageId}`) }
              : undefined,
      })
    })
    return () => setAgentToast(null)
  }, [navigate, wid, t])

  const value = useMemo(
    () =>
      me.data && wid
        ? {
            workspaceId: wid,
            me: me.data,
            overview: overview.data,
            sidebarOpen,
            toggleSidebar: () =>
              setSidebarOpen((o) => {
                if (isDesktop()) setLocalPref('sidebar', !o)
                return !o
              }),
            openPalette: () => setPaletteOpen(true),
            openNewProject: () => setNewProject('project'),
            openNewDocumentation: () => setNewProject('documentation'),
          }
        : null,
    [me.data, wid, overview.data, sidebarOpen],
  )

  if (me.isPending) return <FullScreenLoader />
  if (me.error) {
    // An error from before is being checked again: wait for the answer before leaving.
    if (me.isFetching) return <FullScreenLoader />
    if (sessionEnded) {
      return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
    }
    return <FullScreenLoader />
  }
  if (!value) return <FullScreenLoader />
  if (!me.data.workspaces.some((w) => w.id === wid)) return <NotFound standalone />

  return (
    <WorkspaceContext.Provider value={value}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[60] focus:rounded-[8px] focus:bg-ink focus:px-3 focus:py-2 focus:text-sheet">
        {t('skipToContent')}
      </a>
      <div className="flex h-dvh overflow-hidden bg-desk">
        {/* Mobile overlay */}
        <div
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
          className={cn(
            'fixed inset-0 z-30 bg-[rgb(20_18_14/0.3)] transition-opacity duration-300 min-[900px]:hidden',
            sidebarOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
          )}
        />
        <div
          style={{ '--sidebar-w': `${sidebarWidth}px` } as CSSProperties}
          className={cn(
            'z-40 shrink-0 transition-[width,transform] duration-300 ease-[var(--ease-out-quint)] min-[900px]:relative',
            'max-[900px]:fixed max-[900px]:inset-y-0 max-[900px]:start-0 max-[900px]:w-[272px] max-[900px]:bg-desk max-[900px]:shadow-lg',
            sidebarOpen ? 'max-[900px]:translate-x-0 min-[900px]:w-(--sidebar-w)' : 'max-[900px]:-translate-x-full max-[900px]:rtl:translate-x-full min-[900px]:w-0',
            // Dragging its edge, the panel follows the pointer at once.
            resizing && 'transition-none',
          )}
        >
          {/* Closed, it is off the screen on a phone: inert, so Tab and screen readers skip it too. */}
          <div ref={sidebar} className={cn('h-full w-(--sidebar-w) max-[900px]:w-[272px]', !sidebarOpen && 'min-[900px]:invisible')} inert={!sidebarOpen}>
            <SidePanel />
          </div>
          {sidebarOpen && <SidebarResizer width={sidebarWidth} onWidth={setSidebarWidth} onResizing={setResizing} />}
        </div>
        <main
          id="main"
          tabIndex={-1}
          className={cn('sheet relative my-2 me-2 flex min-w-0 flex-1 flex-col overflow-hidden rounded-[16px] outline-none max-[900px]:m-0 max-[900px]:rounded-none', !sidebarOpen && 'min-[900px]:ms-2')}
        >
          <Outlet />
        </main>
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <NewProjectDialog open={newProject !== null} documentation={newProject === 'documentation'} onOpenChange={(open) => setNewProject(open ? 'project' : null)} />
    </WorkspaceContext.Provider>
  )
}
