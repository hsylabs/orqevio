import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ProjectGlyph } from '../../components/ProjectGlyph'
import { Checkbox } from '../../components/ui/Checkbox'
import { Segmented } from '../../components/ui/Segmented'
import { monogram } from '../../lib/format'
import { useOverview } from '../../lib/queries'

/** Which projects an access reaches and whether it creates them. */
export interface ProjectLimits {
  /** The chosen projects; null for all of them, the ones made later included. */
  projectIds: string[] | null
  createProjects: boolean
}

export const ALL_PROJECTS: ProjectLimits = { projectIds: null, createProjects: true }

/** Chooses them, when creating a token, approving an application or changing an access. */
export function ProjectAccess({ workspaceId, value, onChange, writes }: { workspaceId: string; value: ProjectLimits; onChange: (next: ProjectLimits) => void; writes: boolean }) {
  const { t } = useTranslation('agents')
  const overview = useOverview(workspaceId)
  const projects = overview.data?.projects ?? []
  const chosen = value.projectIds
  const picked = new Set(chosen)
  // Whether it created projects while it reached them all: going back to all doesn't turn that on by itself.
  const createdWithAll = useRef(chosen ? undefined : value.createProjects)

  function toggle(id: string, on: boolean) {
    onChange({ ...value, projectIds: on ? [...(chosen ?? []), id] : (chosen ?? []).filter((other) => other !== id) })
  }

  return (
    <div className="flex flex-col gap-3 rounded-[14px] border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>
          <span className="block text-[13.5px] font-medium">{t('access.projects.label')}</span>
          <span className="block text-[12px] text-ink-3">{t(chosen ? 'access.projects.hintSome' : 'access.projects.hintAll')}</span>
        </span>
        <Segmented
          size="sm"
          label={t('access.projects.group')}
          value={chosen ? 'some' : 'all'}
          // Choosing some starts with none of them, and without creating others: nothing is given by default.
          onChange={(next) => {
            if ((next === 'some') === Boolean(chosen)) return
            if (next === 'all') return onChange({ projectIds: null, createProjects: createdWithAll.current ?? value.createProjects })
            createdWithAll.current = value.createProjects
            onChange({ projectIds: [], createProjects: false })
          }}
          options={[
            { value: 'all', label: t('access.projects.all') },
            { value: 'some', label: t('access.projects.some') },
          ]}
        />
      </div>
      {chosen && (
        <>
          {overview.isPending ? (
            <div className="h-10 animate-pulse rounded-[10px] bg-sunken" />
          ) : projects.length === 0 ? (
            <p className="text-[12.5px] text-ink-3">{t('access.projects.empty')}</p>
          ) : (
            <ul aria-label={t('access.projects.list')} className="flex max-h-[200px] flex-col gap-0.5 overflow-y-auto rounded-[10px] bg-sunken p-1.5">
              {projects.map((project) => (
                <li key={project.id}>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-[8px] px-2 py-1.5 hover:bg-hover">
                    <Checkbox checked={picked.has(project.id)} onChange={(on) => toggle(project.id, on)} label={project.name} />
                    <ProjectGlyph color={project.color} className="size-[18px] shrink-0 text-[10.5px]">
                      {monogram(project.name)}
                    </ProjectGlyph>
                    <span dir="auto" className="min-w-0 flex-1 truncate text-[13px]">{project.name}</span>
                    {project.documentation && <span className="shrink-0 text-[11px] text-ink-3">{t('access.projects.documentation')}</span>}
                  </label>
                </li>
              ))}
            </ul>
          )}
          {!overview.isPending && chosen.length === 0 && <p className="text-[12.5px] text-danger">{t('access.projects.pickOne')}</p>}
        </>
      )}
      <div className="h-px bg-line" />
      <div className="flex items-center justify-between gap-3">
        <span>
          <span className="block text-[13.5px] font-medium">{t('access.projects.create')}</span>
          <span className="block text-[12px] text-ink-3">{t(!writes ? 'access.organize.needsWrite' : chosen ? 'access.projects.createHintSome' : 'access.projects.createHintAll')}</span>
        </span>
        <Checkbox checked={writes && value.createProjects} onChange={(createProjects) => onChange({ ...value, createProjects })} label={t('access.projects.create')} disabled={!writes} />
      </div>
    </div>
  )
}
