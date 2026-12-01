import { Ellipsis, FilePlus, FolderInput, Pencil, SmilePlus, Trash } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { Dialog } from '../../components/ui/Dialog'
import { MenuContent, MenuItem, MenuRoot, MenuSeparator, MenuTrigger } from '../../components/ui/Menu'
import { cn } from '../../lib/cn'
import { IconChoices } from '../docs/IconPicker'
import { MoveBoardDialog } from '../boards/MoveBoardDialog'
import { MovePageDialog } from '../docs/MovePageDialog'
import { useStructureActions } from './actions'
import { useWorkspace } from './workspace'

/**
 * The «⋯» of a row in a list: seen when the row is pointed at or has the focus, and always on a
 * screen used with a finger, which can't point. It sits beside the row's link, never inside it.
 */
const TRIGGER =
  'grid size-7 shrink-0 place-items-center rounded-[7px] text-ink-3 opacity-0 transition-opacity group-hover/row:opacity-100 group-has-[:focus-visible]/row:opacity-100 pointer-coarse:opacity-100 hover:bg-press hover:text-ink focus-visible:opacity-100 data-[state=open]:opacity-100'

type PageRow = { id: string; title: string; icon: string | null; projectId: string; parentId: string | null }

/** Whether the page open now is `path` (a page's or a board's). */
const showing = (pathname: string, path: string) => pathname.endsWith(path)

/**
 * What can be done to a page from any list that shows it, as from the page itself; deleted while
 * open, it leaves for its parent, or its project. `onNewSubpage`: what the list does first, as the
 * sidebar opening the page's branch so the new one shows.
 */
export function PageRowMenu({ page, className, onNewSubpage }: { page: PageRow; className?: string; onNewSubpage?: () => void }) {
  const { t } = useTranslation(['shell', 'common'])
  const { workspaceId, overview } = useWorkspace()
  const actions = useStructureActions(workspaceId)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [moving, setMoving] = useState(false)
  const [choosingIcon, setChoosingIcon] = useState(false)
  const project = overview?.projects.find((p) => p.id === page.projectId)
  const name = page.title || t('common:untitled')
  return (
    <>
      <MenuRoot>
        <MenuTrigger asChild>
          <button type="button" aria-label={t('row.actions', { name })} className={cn(TRIGGER, className)}>
            <Ellipsis className="size-[15px]" />
          </button>
        </MenuTrigger>
        <MenuContent align="end">
          <MenuItem icon={<Pencil />} onSelect={() => void actions.renamePage(page)}>
            {t('row.rename')}
          </MenuItem>
          <MenuItem icon={<SmilePlus />} onSelect={() => setChoosingIcon(true)}>
            {t('row.icon')}
          </MenuItem>
          <MenuItem
            icon={<FilePlus />}
            onSelect={() => {
              onNewSubpage?.()
              void actions.createPage(page.projectId, page.id)
            }}
          >
            {t('row.newSubpage')}
          </MenuItem>
          {project && (
            <MenuItem icon={<FolderInput />} onSelect={() => setMoving(true)}>
              {t('row.move')}
            </MenuItem>
          )}
          <MenuSeparator />
          <MenuItem
            icon={<Trash />}
            danger
            onSelect={async () => {
              const leave = () => navigate(page.parentId ? `/w/${workspaceId}/d/${page.parentId}` : `/w/${workspaceId}/p/${page.projectId}`)
              await actions.deletePage({ id: page.id, title: page.title }, showing(pathname, `/d/${page.id}`) ? leave : undefined)
            }}
          >
            {t('row.deletePage')}
          </MenuItem>
        </MenuContent>
      </MenuRoot>
      <Dialog open={choosingIcon} onOpenChange={setChoosingIcon} title={t('row.icon')} description={name}>
        <IconChoices
          value={page.icon}
          onPick={(icon) => {
            setChoosingIcon(false)
            void actions.setPageIcon(page, icon)
          }}
        />
      </Dialog>
      {project && moving && <MovePageDialog open={moving} onOpenChange={setMoving} page={page} />}
    </>
  )
}

/** What can be done to a board from any list that shows it, as from the board itself; deleted while open, it leaves for its project. */
export function BoardRowMenu({ board, className }: { board: { id: string; name: string; projectId: string }; className?: string }) {
  const { t } = useTranslation(['shell', 'boards'])
  const { workspaceId } = useWorkspace()
  const actions = useStructureActions(workspaceId)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [moving, setMoving] = useState(false)
  return (
    <>
      <MenuRoot>
        <MenuTrigger asChild>
          <button type="button" aria-label={t('row.actions', { name: board.name })} className={cn(TRIGGER, className)}>
            <Ellipsis className="size-[15px]" />
          </button>
        </MenuTrigger>
        <MenuContent align="end">
          <MenuItem icon={<Pencil />} onSelect={() => void actions.renameBoard(board)}>
            {t('row.rename')}
          </MenuItem>
          <MenuItem icon={<FolderInput />} onSelect={() => setMoving(true)}>
            {t('boards:toProject.menu')}
          </MenuItem>
          <MenuSeparator />
          <MenuItem
            icon={<Trash />}
            danger
            onSelect={async () => {
              const leave = () => navigate(`/w/${workspaceId}/p/${board.projectId}`)
              await actions.deleteBoard(board, showing(pathname, `/b/${board.id}`) ? leave : undefined)
            }}
          >
            {t('row.deleteBoard')}
          </MenuItem>
        </MenuContent>
      </MenuRoot>
      {moving && <MoveBoardDialog open={moving} onOpenChange={setMoving} board={board} />}
    </>
  )
}
