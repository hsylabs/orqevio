import { FilePlus, FileText, Pencil, Plus, SquareKanban, Trash } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Phrases } from '../../components/Phrases'
import { ProjectGlyph } from '../../components/ProjectGlyph'
import { Button } from '../../components/ui/Button'
import { cn } from '../../lib/cn'
import { colorStyle } from '../../lib/colors'
import { monogram, relativeTime } from '../../lib/format'
import { PageHeader } from '../shell/PageHeader'
import { ProjectSettingsDialog } from '../shell/ProjectSettingsDialog'
import { useStructureActions } from '../shell/actions'
import { BoardRowMenu, PageRowMenu } from '../shell/RowMenus'
import { NotFound } from '../shell/States'
import { useWorkspace } from '../shell/workspace'

export function ProjectPage() {
  const { t } = useTranslation(['projects', 'docs'])
  const { projectId } = useParams()
  const { workspaceId, overview } = useWorkspace()
  const actions = useStructureActions(workspaceId)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const project = overview?.projects.find((p) => p.id === projectId)

  if (!overview) return <div className="p-10"><div className="skeleton h-10 w-1/3" /></div>
  if (!project) return <NotFound />

  const roots = project.pages.filter((p) => p.parentId === null)
  const childCount = (id: string) => project.pages.filter((p) => p.parentId === id).length
  const recent = [...project.pages].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5)
  const look = colorStyle(project.color)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        crumbs={[{ label: project.name }]}
        actions={
          <>
            <Button variant="ghost" size="sm" icon={<Pencil />} onClick={() => setSettingsOpen(true)}>
              <span className="max-sm:sr-only">{t('edit')}</span>
            </Button>
            <Button variant="ghost" size="sm" iconOnly icon={<Trash />} aria-label={t('delete')} onClick={() => void actions.deleteProject(project)} />
          </>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1040px] px-6 py-10 sm:px-10">
          <div className="animate-rise flex items-start gap-4">
            <ProjectGlyph color={project.color} className="size-12 rounded-[12px] text-[22px]">{monogram(project.name)}</ProjectGlyph>
            <div className="min-w-0">
              <h1 className="font-display text-[34px] leading-tight font-medium tracking-[-0.02em]">
                <Phrases text={project.name} />
              </h1>
              <p className="mt-1 text-[14px] text-ink-2">
                {project.description || t('summary', { boards: t('boardCount', { count: project.boards.length }), pages: t('pageCount', { count: project.pages.length }) })}
              </p>
            </div>
          </div>

          <section className="mt-10">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[11.5px] font-semibold tracking-[0.08em] text-ink-3 uppercase">{t('boards.title')}</h2>
              <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => void actions.createBoard(project.id)}>
                {t('boards.new')}
              </Button>
            </div>
            {project.boards.length ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {project.boards.map((b, i) => (
                  <div key={b.id} className="group/row relative">
                  <Link
                    to={`/w/${workspaceId}/b/${b.id}`}
                    style={{ animationDelay: `${i * 40}ms` }}
                    className="animate-rise group relative block h-full overflow-hidden rounded-[14px] border border-line bg-surface p-4 shadow-sm transition-all group-hover/row:-translate-y-0.5 group-hover/row:border-line-strong group-hover/row:shadow-md"
                  >
                    <div className="mb-6 flex gap-1.5" aria-hidden="true">
                      {[0.9, 0.6, 0.35].map((o, k) => (
                        <span key={k} className={cn('h-10 flex-1 rounded-[6px] bg-sunken', look.className)} style={{ ...look.style, boxShadow: `inset 0 3px 0 color-mix(in oklab, var(--c) ${o * 100}%, transparent)` }} />
                      ))}
                    </div>
                    <p className="flex items-center gap-2 text-[14.5px] font-semibold">
                      <SquareKanban className="size-4 shrink-0 text-ink-3" />
                      <span className="min-w-0">
                        <Phrases text={b.name} />
                      </span>
                    </p>
                    <p className="mt-0.5 text-[12.5px] text-ink-3">{t('boards.openCards', { count: b.cardCount })}</p>
                  </Link>
                  <BoardRowMenu board={b} className="absolute end-2.5 bottom-2.5" />
                  </div>
                ))}
              </div>
            ) : (
              <button type="button" onClick={() => void actions.createBoard(project.id)} className="w-full rounded-[14px] border border-dashed border-line-strong px-5 py-8 text-center text-[13.5px] text-ink-3 transition-colors hover:border-ink-3 hover:text-ink-2">
                {t('boards.empty')}
              </button>
            )}
          </section>

          <section className="mt-10">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[11.5px] font-semibold tracking-[0.08em] text-ink-3 uppercase">{t('docs.title')}</h2>
              <Button size="sm" variant="ghost" icon={<FilePlus />} onClick={() => void actions.createPage(project.id)}>
                {t('docs.new')}
              </Button>
            </div>
            {roots.length ? (
              <ul className="overflow-hidden rounded-[14px] border border-line bg-surface shadow-sm">
                {roots.map((p) => (
                  <li key={p.id} className="group/row flex items-center border-b border-line pe-2 transition-colors last:border-b-0 hover:bg-hover">
                    <Link to={`/w/${workspaceId}/d/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 ps-4">
                      <span className="w-5 text-center text-[16px]">{p.icon ?? <FileText className="size-4 text-ink-3" />}</span>
                      <span dir="auto" className="min-w-0 flex-1 truncate text-[14px] font-medium">{p.title || t('untitled', { ns: 'common' })}</span>
                      {childCount(p.id) > 0 && <span className="text-[12px] text-ink-3">{t('docs.subpages', { count: childCount(p.id) })}</span>}
                    </Link>
                    <PageRowMenu page={p} className="ms-1" />
                  </li>
                ))}
              </ul>
            ) : (
              <button type="button" onClick={() => void actions.createPage(project.id)} className="w-full rounded-[14px] border border-dashed border-line-strong px-5 py-8 text-center text-[13.5px] text-ink-3 transition-colors hover:border-ink-3 hover:text-ink-2">
                {t('docs.empty')}
              </button>
            )}
          </section>

          {recent.length > 0 && (
            <section className="mt-10">
              <h2 className="mb-3 text-[11.5px] font-semibold tracking-[0.08em] text-ink-3 uppercase">{t('recent')}</h2>
              <ul className="overflow-hidden rounded-[14px] border border-line bg-surface shadow-sm">
                {recent.map((p) => (
                  <li key={p.id} className="group/row flex items-center border-b border-line pe-2 transition-colors last:border-b-0 hover:bg-hover">
                    <Link to={`/w/${workspaceId}/d/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 ps-4">
                      <span className="w-5 text-center text-[15px]">{p.icon ?? <FileText className="size-4 text-ink-3" />}</span>
                      <span dir="auto" className="min-w-0 flex-1 truncate text-[13.5px]">{p.title || t('untitled', { ns: 'common' })}</span>
                      <span className="shrink-0 text-[12px] text-ink-3">{relativeTime(p.updatedAt)}</span>
                    </Link>
                    <PageRowMenu page={p} className="ms-1" />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
      <ProjectSettingsDialog project={project} open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  )
}
