import type { PageNodeDTO, ProjectTreeDTO } from '@orqevio/shared'
import { CornerDownRight, FileText, FolderOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Dialog } from '../../components/ui/Dialog'
import { errorMessage, post } from '../../lib/api'
import { cn } from '../../lib/cn'
import { keys, queryClient } from '../../lib/queries'
import { useWorkspace } from '../shell/workspace'

type PageRef = { id: string; projectId: string; parentId: string | null }

/** The page and every page below it: none of them can be where it goes. */
function familyOf(pages: PageNodeDTO[], pageId: string) {
  const family = new Set<string>([pageId])
  let grew = true
  while (grew) {
    grew = false
    for (const p of pages)
      if (p.parentId && family.has(p.parentId) && !family.has(p.id)) {
        family.add(p.id)
        grew = true
      }
  }
  return family
}

/** A project's pages as its tree shows them, each with how deep it is, leaving out `skip`. */
function ordered(pages: PageNodeDTO[], skip: Set<string>) {
  const out: Array<{ page: PageNodeDTO; depth: number }> = []
  const walk = (parent: string | null, depth: number) => {
    for (const p of pages.filter((x) => x.parentId === parent)) {
      if (skip.has(p.id)) continue
      out.push({ page: p, depth })
      walk(p.id, depth + 1)
    }
  }
  walk(null, 0)
  return out
}

/**
 * Where a page goes, with its subpages: under another page or at the top of its project, or of
 * another project of the workspace. Its own project comes first.
 */
export function MovePageDialog({ open, onOpenChange, page }: { open: boolean; onOpenChange: (o: boolean) => void; page: PageRef }) {
  const { t } = useTranslation('docs')
  const { workspaceId, overview } = useWorkspace()
  const all = overview?.projects ?? []
  const home = all.find((p) => p.id === page.projectId)
  const projects = [...(home ? [home] : []), ...all.filter((p) => p.id !== page.projectId)]
  const blocked = familyOf(home?.pages ?? [], page.id)
  const parentId = home?.pages.find((p) => p.id === page.id)?.parentId ?? page.parentId

  async function move(project: ProjectTreeDTO, to: string | null) {
    const other = project.id !== page.projectId
    try {
      await post(`/pages/${page.id}/move`, { parentId: to, index: 100_000, ...(other && { projectId: project.id }) })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.overview(workspaceId) }),
        // Its page, and the lists of subpages it left and went to.
        queryClient.invalidateQueries({ queryKey: ['page'] }),
        queryClient.invalidateQueries({ queryKey: keys.home(workspaceId) }),
      ])
      onOpenChange(false)
      toast.success(other ? t('move.movedToProject', { project: project.name }) : t('move.moved'))
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t('move.title')} description={t('move.description')}>
      <div className="flex max-h-[50vh] flex-col overflow-y-auto">
        {projects.map((project) => {
          const own = project.id === page.projectId
          return (
            <div key={project.id} role="group" aria-label={project.name} className="flex flex-col gap-0.5 border-line not-first:mt-1 not-first:border-t not-first:pt-1">
              <button
                type="button"
                disabled={own && parentId === null}
                onClick={() => void move(project, null)}
                className="flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-start text-[13.5px] hover:bg-hover disabled:opacity-40"
              >
                <FolderOpen className="size-4 text-ink-3" />
                <span className="font-medium">{project.name}</span>
                <span className="text-[12px] text-ink-3">{t('move.root')}</span>
              </button>
              {ordered(project.pages, own ? blocked : new Set()).map(({ page: p, depth }) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={own && parentId === p.id}
                  onClick={() => void move(project, p.id)}
                  style={{ paddingInlineStart: 10 + depth * 18 }}
                  className={cn('flex items-center gap-2.5 rounded-[9px] py-2 pe-2.5 text-start text-[13.5px] hover:bg-hover disabled:opacity-40')}
                >
                  {depth > 0 ? <CornerDownRight className="size-3.5 text-ink-4" /> : null}
                  <span className="w-4 text-center text-[13px]">{p.icon ?? <FileText className="size-4 text-ink-3" />}</span>
                  <span dir="auto" className="truncate">{p.title || t('untitled', { ns: 'common' })}</span>
                </button>
              ))}
            </div>
          )
        })}
      </div>
    </Dialog>
  )
}
