import type { BoardRefDTO, ProjectColor, ProjectDTO } from '@orqevio/shared'
import { DEFAULT_COLUMNS } from '@orqevio/shared'
import { type FormEvent, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { ColorPicker } from '../../components/ColorPicker'
import { Button } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Checkbox'
import { Dialog } from '../../components/ui/Dialog'
import { Field } from '../../components/ui/Field'
import { currentLocale } from '../../i18n'
import { errorMessage, post } from '../../lib/api'
import { formatList } from '../../lib/format'
import { keys, queryClient } from '../../lib/queries'
import { useWorkspace } from './workspace'

export function NewProjectDialog({ open, documentation, onOpenChange }: { open: boolean; documentation: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation(['shell', 'common'])
  const { workspaceId } = useWorkspace()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [color, setColor] = useState<ProjectColor>('cobalt')
  const [withBoard, setWithBoard] = useState(true)
  const [isDocumentation, setDocumentation] = useState(false)
  const [busy, setBusy] = useState(false)

  // Documentation rarely starts with a board; one can still be asked for.
  const markAs = (value: boolean) => {
    setDocumentation(value)
    setWithBoard(!value)
  }
  // Each time it opens, set as asked for; what was typed stays.
  useEffect(() => {
    if (open) markAs(documentation)
  }, [open, documentation])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    try {
      const project = await post<ProjectDTO>(`/workspaces/${workspaceId}/projects`, { name: name.trim(), color, documentation: isDocumentation })
      let target = `/w/${workspaceId}/p/${project.id}`
      if (withBoard) {
        const board = await post<BoardRefDTO>(`/projects/${project.id}/boards`, { name: t('newProject.boardName') })
        target = `/w/${workspaceId}/b/${board.id}`
      }
      await queryClient.invalidateQueries({ queryKey: keys.overview(workspaceId) })
      onOpenChange(false)
      setName('')
      navigate(target)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={isDocumentation ? t('newProject.documentationTitle') : t('newProject.title')} description={t('newProject.description')}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <Field label={t('newProject.name')} value={name} onChange={(e) => setName(e.target.value)} placeholder={isDocumentation ? t('newProject.documentationPlaceholder') : t('newProject.namePlaceholder')} maxLength={80} autoFocus />
        <div className="flex flex-col gap-2">
          <span className="text-[12.5px] font-medium text-ink-2">{t('newProject.color')}</span>
          <ColorPicker value={color} onChange={setColor} custom />
        </div>
        <label className="flex cursor-pointer items-start gap-3 rounded-[12px] border border-line bg-surface p-3">
          <Checkbox checked={isDocumentation} onChange={markAs} label={t('newProject.documentation')} className="mt-0.5" />
          <span>
            <span className="block text-[13.5px] font-medium">{t('newProject.documentation')}</span>
            <span className="block text-[12.5px] text-ink-3">{t('newProject.documentationHint')}</span>
          </span>
        </label>
        <label className="-mt-3 flex cursor-pointer items-start gap-3 rounded-[12px] border border-line bg-surface p-3">
          <Checkbox checked={withBoard} onChange={setWithBoard} label={t('newProject.withBoard')} className="mt-0.5" />
          <span>
            <span className="block text-[13.5px] font-medium">{t('newProject.startWithBoard')}</span>
            <span className="block text-[12.5px] text-ink-3">
              {t('newProject.boardHint', { columns: formatList(DEFAULT_COLUMNS[currentLocale()].map((text) => t('common:quoted', { text }))) })}
            </span>
          </span>
        </label>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!name.trim()}>
            {t('newProject.create')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
