import type { PageNodeDTO, ProjectTreeDTO } from '@orqevio/shared'
import type { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useQueryClient } from '@tanstack/react-query'
import {
  BookOpen,
  Bot,
  Check,
  ChevronRight,
  ChevronsUpDown,
  Ellipsis,
  FileText,
  FolderKanban,
  House,
  LockKeyhole,
  LogOut,
  Monitor,
  Moon,
  Plus,
  Search,
  Settings,
  SquareKanban,
  Sun,
  Trash,
  Trash2,
  Pencil,
} from 'lucide-react'
import { type ReactNode, type Ref, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, type NavLinkProps, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { LogoMark } from '../../components/Logo'
import { ProjectGlyph } from '../../components/ProjectGlyph'
import { Avatar } from '../../components/ui/Avatar'
import { Kbd } from '../../components/ui/Kbd'
import { MenuContent, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuRoot, MenuSeparator, MenuTrigger } from '../../components/ui/Menu'
import { usePrompt } from '../../components/ui/prompt'
import { OverflowTooltip, Tooltip } from '../../components/ui/Tooltip'
import { errorMessage, patch, post } from '../../lib/api'
import { cn } from '../../lib/cn'
import { monogram } from '../../lib/format'
import { clearPhrases } from '../../lib/phrases'
import { keys, useUpdates } from '../../lib/queries'
import { useAgentLive } from '../../lib/realtime'
import { applyTheme } from '../../lib/theme'
import { lockVaultEverywhere, useVaultLocked } from '../vault/session'
import { useStructureActions } from './actions'
import { BoardRowMenu, PageRowMenu } from './RowMenus'
import { ProjectSettingsDialog } from './ProjectSettingsDialog'
import { SidebarList, SidebarOrder, levelShift, useDragging, useExpanded, useShownPages, useSidebarSortable } from './SidebarOrder'
import { useWorkspace } from './workspace'

export function Sidebar() {
  const { t } = useTranslation(['shell', 'common'])
  const { workspaceId, overview, openPalette, openNewProject, openNewDocumentation } = useWorkspace()
  const agentLive = useAgentLive()
  const vaultLocked = useVaultLocked()
  const base = `/w/${workspaceId}`
  // General documentation has its own list, above the projects, once there is any.
  const documentation = overview?.projects.filter((p) => p.documentation) ?? []
  const projects = overview?.projects.filter((p) => !p.documentation) ?? []
  const hasDocumentation = documentation.length > 0

  return (
    <nav aria-label={t('nav.label')} className="flex h-full flex-col px-2.5 pt-2.5 pb-2">
      <WorkspaceSwitcher live={agentLive} />

      <button
        type="button"
        onClick={openPalette}
        className="mt-2 flex h-8.5 items-center gap-2 rounded-[9px] border border-line bg-surface/70 px-2.5 text-[13px] text-ink-3 shadow-sm transition-colors hover:border-line-strong hover:text-ink-2"
      >
        <Search className="size-[15px] shrink-0" />
        <span className="min-w-0 flex-1 truncate text-start">{t('nav.search')}</span>
        <Kbd keys={['mod', 'K']} />
      </button>

      <div className="mt-3 flex flex-col gap-px">
        <NavItem to={base} end icon={<House />}>
          {t('nav.home')}
        </NavItem>
        <NavItem to={`${base}/vault`} icon={<LockKeyhole />} trailing={<VaultState locked={vaultLocked} />}>
          {t('nav.vault')}
        </NavItem>
        <NavItem to={`${base}/agents`} icon={<Bot />} trailing={agentLive ? <span className="live-dot me-1" aria-label={t('nav.agentLive')} /> : null}>
          {t('nav.agents')}
        </NavItem>
        <NavItem to={`${base}/trash`} icon={<Trash2 />}>
          {t('nav.trash')}
        </NavItem>
      </div>

      {/* With documentation, each list's heading scrolls with it: one left above would seem to head the other. */}
      {!hasDocumentation && <SectionHeader label={t('nav.projects')} add={t('nav.newProject')} onAdd={openNewProject} className="mt-5" />}

      <div className={cn('-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-4', hasDocumentation ? 'mt-5' : 'mt-1')}>
        {overview ? (
          overview.projects.length ? (
            <SidebarOrder workspaceId={workspaceId} overview={overview}>
              {hasDocumentation && (
                <>
                  <SectionHeader label={t('nav.documentation')} add={t('nav.newDocumentation')} onAdd={openNewDocumentation} className="mb-1" />
                  <ProjectList projects={documentation} />
                  <SectionHeader label={t('nav.projects')} add={t('nav.newProject')} onAdd={openNewProject} className="mt-4 mb-1" />
                </>
              )}
              <ProjectList projects={projects} />
            </SidebarOrder>
          ) : (
            <button
              type="button"
              onClick={openNewProject}
              className="mt-1 w-full rounded-[10px] border border-dashed border-line-strong px-3 py-4 text-start text-[12.5px] text-ink-3 transition-colors hover:border-ink-3 hover:text-ink-2"
            >
              <span className="block font-medium text-ink-2">{t('nav.firstProject.title')}</span>
              {t('nav.firstProject.body')}
            </button>
          )
        ) : (
          <div className="flex flex-col gap-2 px-2 pt-2">
            <div className="skeleton h-5 w-3/4" />
            <div className="skeleton h-5 w-2/3" />
            <div className="skeleton h-5 w-4/5" />
          </div>
        )}
      </div>

      <UserMenu />
    </nav>
  )
}

function SectionHeader({ label, add, onAdd, className }: { label: string; add: string; onAdd: () => void; className?: string }) {
  return (
    <div className={cn('flex items-center justify-between pe-1 ps-2.5', className)}>
      <span data-sidebar-heading className="text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">{label}</span>
      <Tooltip label={add}>
        <button type="button" onClick={onAdd} aria-label={add} className="grid size-6 place-items-center rounded-[7px] text-ink-3 hover:bg-hover hover:text-ink">
          <Plus className="size-[15px]" />
        </button>
      </Tooltip>
    </div>
  )
}

function ProjectList({ projects }: { projects: ProjectTreeDTO[] }) {
  return (
    <SidebarList ids={projects.map((p) => p.id)}>
      {projects.map((p) => (
        <ProjectItem key={p.id} project={p} />
      ))}
    </SidebarList>
  )
}

function VaultState({ locked }: { locked: boolean }) {
  const { t } = useTranslation(['shell', 'common'])
  return (
    <span
      className={cn('me-1 size-1.5 rounded-full transition-colors', locked ? 'bg-ink-4' : 'bg-ok')}
      aria-label={locked ? t('nav.vaultLocked') : t('nav.vaultUnlocked')}
      title={locked ? t('nav.vaultLocked') : t('nav.vaultUnlocked')}
    />
  )
}

function NavItem({ to, end, icon, children, trailing }: { to: string; end?: boolean; icon: ReactNode; children: ReactNode; trailing?: ReactNode }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'group relative flex h-8 items-center gap-2.5 rounded-[8px] px-2.5 text-[13.5px] transition-colors [&>svg]:size-[16px] [&>svg]:shrink-0',
          isActive ? 'bg-surface font-medium text-ink shadow-sm [&>svg]:text-accent' : 'text-ink-2 hover:bg-hover hover:text-ink group-hover/row:bg-hover group-hover/row:text-ink [&>svg]:text-ink-3',
        )
      }
    >
      {icon}
      <span className="flex-1 truncate">{children}</span>
      {trailing}
    </NavLink>
  )
}

function WorkspaceSwitcher({ live }: { live: boolean }) {
  const { t } = useTranslation(['shell', 'common'])
  const { me, workspaceId } = useWorkspace()
  const navigate = useNavigate()
  const prompt = usePrompt()
  const queryClient = useQueryClient()
  const current = me.workspaces.find((w) => w.id === workspaceId)
  const name = current?.name ?? t('workspace.fallback')
  const nameRef = useRef<HTMLSpanElement>(null)

  async function createWorkspace() {
    const name = await prompt({ title: t('workspace.new'), description: t('workspace.newDescription'), label: t('workspace.name'), confirmLabel: t('workspace.create'), maxLength: 60 })
    if (!name) return
    try {
      const w = await post<{ id: string }>('/workspaces', { name })
      await queryClient.invalidateQueries({ queryKey: keys.me })
      navigate(`/w/${w.id}`)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <MenuRoot>
      <OverflowTooltip label={name} text={nameRef}>
        <MenuTrigger asChild>
          <button type="button" className="flex h-10 items-center gap-2.5 rounded-[10px] px-1.5 text-start transition-colors hover:bg-hover aria-expanded:bg-hover">
            <LogoMark size={28} live={live} />
            <span className="min-w-0 flex-1">
              <span ref={nameRef} dir="auto" className="block truncate text-[13.5px] leading-tight font-semibold">
                {name}
              </span>
              <span className="block text-[11.5px] leading-tight text-ink-3">Orqevio</span>
            </span>
            <ChevronsUpDown className="size-[14px] text-ink-3" />
          </button>
        </MenuTrigger>
      </OverflowTooltip>
      <MenuContent align="start" className="w-[240px]">
        <MenuLabel>{t('workspace.heading')}</MenuLabel>
        {me.workspaces.map((w) => (
          <MenuItem key={w.id} current={w.id === workspaceId} onSelect={() => navigate(`/w/${w.id}`)} icon={<span className="glyph c-slate size-5 text-[11px]">{monogram(w.name)}</span>}>
            <span className="flex items-center justify-between gap-2">
              <span dir="auto" className="truncate">{w.name}</span>
              {w.id === workspaceId && <Check className="size-[14px] text-accent" />}
            </span>
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem icon={<Plus />} onSelect={createWorkspace}>
          {t('workspace.new')}
        </MenuItem>
        <MenuItem icon={<Settings />} onSelect={() => navigate(`/w/${workspaceId}/settings`)}>
          {t('workspace.settings')}
        </MenuItem>
      </MenuContent>
    </MenuRoot>
  )
}

type Sortable = ReturnType<typeof useSortable>

/**
 * Where a dragged row is drawn: its node follows the drag, its link starts it. The link stays a
 * link (Enter opens it); space picks it up, as the screen reader is told.
 */
const dragged = (sortable: Sortable, shift = 0) => ({
  node: {
    ref: sortable.setNodeRef,
    style: { transform: CSS.Translate.toString(sortable.transform && { ...sortable.transform, x: sortable.isDragging ? shift : 0 }), transition: sortable.transition },
  },
  link: {
    ref: sortable.setActivatorNodeRef,
    ...sortable.listeners,
    'aria-describedby': sortable.attributes['aria-describedby'],
    // Which row's link it is: dropped with the keyboard, it keeps the focus.
    'data-row': String(sortable.data.id),
  },
})

/** Picked up, a row stands out; a finger resting on it neither selects its text nor opens a menu. */
const LIFTABLE = 'select-none [-webkit-touch-callout:none]'

function ProjectItem({ project }: { project: ProjectTreeDTO }) {
  const { t } = useTranslation(['shell', 'common'])
  const { workspaceId } = useWorkspace()
  const location = useLocation()
  const actions = useStructureActions(workspaceId)
  const [open, toggle] = useExpanded(project.id, true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const base = `/w/${workspaceId}`
  const roots = project.pages.filter((p) => p.parentId === null)
  const active = location.pathname === `${base}/p/${project.id}`
  const sortable = useSidebarSortable({ kind: 'project', id: project.id, projectId: project.id, documentation: project.documentation })
  const drag = dragged(sortable)
  const dragging = useDragging()
  const nameRef = useRef<HTMLSpanElement>(null)
  const pageIds = useShownPages(project)

  return (
    <div {...drag.node} className={cn('mt-0.5', sortable.isDragging && 'relative z-10 rounded-[8px] bg-surface shadow-md')}>
      <div className={cn('group flex h-8 items-center gap-1 rounded-[8px] pe-1 transition-colors', active ? 'bg-surface shadow-sm' : 'hover:bg-hover')}>
        <button
          type="button"
          onClick={() => toggle()}
          aria-label={open ? t('project.collapse', { name: project.name }) : t('project.expand', { name: project.name })}
          aria-expanded={open}
          className="grid size-6 shrink-0 place-items-center rounded-[6px] text-ink-4 hover:text-ink"
        >
          <ChevronRight className={cn('size-[13px] transition-transform duration-200', open ? 'rotate-90' : 'rtl:rotate-180')} />
        </button>
        <OverflowTooltip label={project.name} text={nameRef} disabled={dragging !== null}>
          <NavLink to={`${base}/p/${project.id}`} {...drag.link} className={cn('flex min-w-0 flex-1 items-center gap-2 py-1 text-[13.5px]', LIFTABLE)}>
            <ProjectGlyph color={project.color} className="size-[18px] text-[10.5px]">{monogram(project.name)}</ProjectGlyph>
            <span ref={nameRef} data-project-name dir="auto" className={cn('truncate', active ? 'font-medium text-ink' : 'text-ink-2 group-hover:text-ink')}>
              {project.name}
            </span>
          </NavLink>
        </OverflowTooltip>
        <MenuRoot>
          <MenuTrigger asChild>
            <button type="button" aria-label={t('project.actions', { name: project.name })} className="grid size-6 place-items-center rounded-[6px] text-ink-3 opacity-0 group-hover:opacity-100 hover:bg-press hover:text-ink focus-visible:opacity-100 data-[state=open]:opacity-100">
              <Ellipsis className="size-[15px]" />
            </button>
          </MenuTrigger>
          <MenuContent align="start">
            <MenuItem icon={<SquareKanban />} onSelect={() => void actions.createBoard(project.id)}>
              {t('project.newBoard')}
            </MenuItem>
            <MenuItem icon={<FileText />} onSelect={() => void actions.createPage(project.id)}>
              {t('project.newPage')}
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={<Pencil />} onSelect={() => setSettingsOpen(true)}>
              {t('project.rename')}
            </MenuItem>
            <MenuItem icon={project.documentation ? <FolderKanban /> : <BookOpen />} onSelect={() => void actions.markDocumentation(project, !project.documentation)}>
              {t(project.documentation ? 'project.toProjects' : 'project.toDocumentation')}
            </MenuItem>
            <MenuItem icon={<Trash />} danger onSelect={() => void actions.deleteProject(project)}>
              {t('project.delete')}
            </MenuItem>
          </MenuContent>
        </MenuRoot>
        <Tooltip label={t('project.newPage')}>
          <button type="button" onClick={() => void actions.createPage(project.id)} aria-label={t('project.newPageIn', { name: project.name })} className="grid size-6 place-items-center rounded-[6px] text-ink-3 opacity-0 group-hover:opacity-100 hover:bg-press hover:text-ink focus-visible:opacity-100">
            <Plus className="size-[15px]" />
          </button>
        </Tooltip>
      </div>
      {open && !sortable.isDragging && (
        <div className="relative ms-[13px] border-s border-line ps-1.5">
          <SidebarList ids={project.boards.map((b) => b.id)}>
            {project.boards.map((b) => (
              <BoardItem key={b.id} board={b} projectId={project.id} />
            ))}
          </SidebarList>
          <SidebarList ids={pageIds}>
            {roots.map((p) => (
              <PageItem key={p.id} page={p} all={project.pages} projectId={project.id} depth={0} />
            ))}
          </SidebarList>
          {project.boards.length === 0 && roots.length === 0 && <p className="px-2 py-1.5 text-[12px] text-ink-3">{t('project.empty')}</p>}
        </div>
      )}
      <ProjectSettingsDialog project={project} open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  )
}

function BoardItem({ board, projectId }: { board: ProjectTreeDTO['boards'][number]; projectId: string }) {
  const { workspaceId } = useWorkspace()
  const sortable = useSidebarSortable({ kind: 'board', id: board.id, projectId })
  return (
    <TreeLink
      to={`/w/${workspaceId}/b/${board.id}`}
      icon={<SquareKanban />}
      label={board.name}
      trailing={board.cardCount ? <span className="font-mono text-[10.5px] text-ink-3">{board.cardCount}</span> : null}
      menu={<BoardRowMenu board={board} />}
      sortable={sortable}
    />
  )
}

/**
 * A NavLink whose classes depend on whether it is the current page, given as `classFor`: unlike
 * a `className` function, that survives a tooltip's trigger merging its own props into the link.
 */
function StyledNavLink({ classFor, ref, ...props }: Omit<NavLinkProps, 'className'> & { classFor: (isActive: boolean) => string; className?: string; ref?: Ref<HTMLAnchorElement> }) {
  delete props.className
  return <NavLink ref={ref} {...props} className={({ isActive }) => classFor(isActive)} />
}

function TreeLink({
  to,
  icon,
  label,
  trailing,
  onToggle,
  expanded,
  hasChildren,
  extra,
  menu,
  sortable,
  shift,
}: {
  to: string
  icon: ReactNode
  label: string
  trailing?: ReactNode
  onToggle?: () => void
  expanded?: boolean
  hasChildren?: boolean
  extra?: ReactNode
  menu?: ReactNode
  sortable?: Sortable
  /** While dragged, how far sideways it is drawn: a page going in or out a level. */
  shift?: number
}) {
  const { t } = useTranslation('shell')
  const drag = sortable ? dragged(sortable, shift) : null
  const dragging = useDragging()
  const labelRef = useRef<HTMLSpanElement>(null)
  const link = (
    <OverflowTooltip label={label} text={labelRef} disabled={dragging !== null}>
      <StyledNavLink
        to={to}
        {...drag?.link}
        classFor={(isActive) =>
          cn(
            'group/tree relative flex h-7.5 items-center gap-2 rounded-[7px] pe-1 ps-1.5 text-[13px] transition-colors [&>svg]:size-[14px] [&>svg]:shrink-0',
            drag && LIFTABLE,
            // Room for its «⋯» beside it, while it shows.
            menu ? 'group-hover/row:pe-8 group-has-[:focus-visible]/row:pe-8 group-has-data-[state=open]/row:pe-8 pointer-coarse:pe-8' : null,
            isActive ? 'bg-surface font-medium text-ink shadow-sm [&>svg]:text-accent' : 'text-ink-2 hover:bg-hover hover:text-ink group-hover/row:bg-hover group-hover/row:text-ink [&>svg]:text-ink-3',
          )
        }
      >
        {hasChildren ? (
          <span
            role="button"
            tabIndex={-1}
            aria-label={expanded ? t('tree.collapse') : t('tree.expand')}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onToggle?.()
            }}
            className="-ms-0.5 grid size-4 shrink-0 place-items-center rounded-[4px] text-ink-4 hover:text-ink"
          >
            <ChevronRight className={cn('size-[11px] transition-transform', expanded ? 'rotate-90' : 'rtl:rotate-180')} />
          </span>
        ) : null}
        {icon}
        <span ref={labelRef} dir="auto" className="min-w-0 flex-1 truncate">
          {label}
        </span>
        {extra}
        {trailing}
      </StyledNavLink>
    </OverflowTooltip>
  )
  if (!menu && !drag) return link
  return (
    <div {...drag?.node} className={cn('group/row relative', sortable?.isDragging && 'z-10 rounded-[7px] bg-surface shadow-md')}>
      {link}
      {menu && <div className="absolute top-1/2 end-0.5 -translate-y-1/2">{menu}</div>}
    </div>
  )
}

/**
 * How far a page's subpages go in: the full step down to the fourth level, a narrow one down to
 * the eighth and none past that, 78 px at most, so a title keeps room to be read however deep the
 * tree goes. The path at the top of the page names every level.
 */
function nested(depth: number) {
  if (depth < 3) return 'ms-[11px] border-s border-line ps-1.5'
  if (depth < 7) return 'ms-[5px] border-s border-line'
  return ''
}

function PageItem({ page, all, projectId, depth }: { page: PageNodeDTO; all: PageNodeDTO[]; projectId: string; depth: number }) {
  const { t } = useTranslation(['shell', 'common'])
  const { workspaceId } = useWorkspace()
  const actions = useStructureActions(workspaceId)
  const children = all.filter((p) => p.parentId === page.id)
  const [open, toggle] = useExpanded(page.id, false)
  const sortable = useSidebarSortable({ kind: 'page', id: page.id, projectId })
  const dragging = useDragging()
  // Dragged, it goes without what it holds, drawn at the level it would go to.
  const goes = sortable.isDragging && dragging?.goes ? dragging.goes.depth : depth
  return (
    <div>
      <TreeLink
        sortable={sortable}
        shift={levelShift(depth, goes)}
        to={`/w/${workspaceId}/d/${page.id}`}
        icon={page.icon ? <span className="w-[14px] text-center text-[13px] leading-none">{page.icon}</span> : <FileText />}
        label={page.title || t('common:untitled')}
        hasChildren={children.length > 0}
        expanded={open}
        onToggle={() => toggle()}
        menu={<PageRowMenu page={page} onNewSubpage={() => toggle(true)} />}
        extra={
          <span
            role="button"
            tabIndex={-1}
            aria-label={t('tree.newSubpage')}
            title={t('tree.newSubpage')}
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              toggle(true)
              void actions.createPage(projectId, page.id)
            }}
            className="grid size-5 shrink-0 place-items-center rounded-[5px] text-ink-3 opacity-0 group-hover/row:opacity-100 group-hover/tree:opacity-100 hover:bg-press hover:text-ink"
          >
            <Plus className="size-[13px]" />
          </span>
        }
      />
      {open && children.length > 0 && !sortable.isDragging && (
        <div className={nested(depth)}>
          {children.map((c) => (
            <PageItem key={c.id} page={c} all={all} projectId={projectId} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  )
}

function UserMenu() {
  const { t } = useTranslation(['shell', 'common'])
  const { me, workspaceId } = useWorkspace()
  const updateAvailable = useUpdates().data?.updateAvailable ?? false
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [theme, setTheme] = useState(me.user.theme)
  const nameRef = useRef<HTMLSpanElement>(null)

  async function changeTheme(value: string) {
    const next = value as typeof theme
    setTheme(next)
    applyTheme(next)
    try {
      await patch('/account', { theme: next })
      await queryClient.invalidateQueries({ queryKey: keys.me })
    } catch {
      // The local preference already applied; the account sync can be retried later.
    }
  }

  async function logout() {
    // Before, so nothing of the vault stays on screen in any tab while signing out; and after, so
    // the other tabs, checking their session again, find it gone and show the sign-in screen.
    lockVaultEverywhere()
    await post('/auth/logout').catch(() => {})
    lockVaultEverywhere()
    queryClient.clear()
    clearPhrases()
    navigate('/login', { replace: true })
  }

  return (
    <MenuRoot>
      <OverflowTooltip label={me.user.name} text={nameRef}>
        <MenuTrigger asChild>
          <button type="button" className="flex h-10 items-center gap-2.5 rounded-[10px] px-1.5 text-start transition-colors hover:bg-hover aria-expanded:bg-hover">
            <span className="relative">
              <Avatar name={me.user.name} size={26} />
              {updateAvailable && <span aria-label={t('user.updateAvailable')} className="absolute -top-0.5 -end-0.5 size-2.5 rounded-full bg-accent ring-2 ring-desk" />}
            </span>
            <span ref={nameRef} dir="auto" className="min-w-0 flex-1 truncate text-[13px] leading-tight font-medium">
              {me.user.name}
            </span>
          </button>
        </MenuTrigger>
      </OverflowTooltip>
      <MenuContent align="start" side="top" className="w-[240px]">
        <MenuItem icon={<Settings />} onSelect={() => navigate(`/w/${workspaceId}/settings`)}>
          <span className="flex items-center justify-between gap-2">
            {t('user.settings')}
            {updateAvailable && <span className="rounded-full bg-accent-soft px-1.5 py-px text-[11px] font-medium text-accent">{t('user.newVersion')}</span>}
          </span>
        </MenuItem>
        <MenuSeparator />
        <MenuLabel>{t('user.appearance')}</MenuLabel>
        <MenuRadioGroup value={theme} onValueChange={changeTheme}>
          <MenuRadioItem value="system" icon={<Monitor />}>
            {t('user.theme.system')}
          </MenuRadioItem>
          <MenuRadioItem value="light" icon={<Sun />}>
            {t('user.theme.light')}
          </MenuRadioItem>
          <MenuRadioItem value="dark" icon={<Moon />}>
            {t('user.theme.dark')}
          </MenuRadioItem>
        </MenuRadioGroup>
        <MenuSeparator />
        <MenuItem icon={<LogOut />} onSelect={logout}>
          {t('user.signOut')}
        </MenuItem>
      </MenuContent>
    </MenuRoot>
  )
}
