import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ProjectGlyph } from '../../components/ProjectGlyph'
import { Dialog } from '../../components/ui/Dialog'
import { errorMessage, patch } from '../../lib/api'
import { monogram } from '../../lib/format'
import { keys, queryClient } from '../../lib/queries'
import { useWorkspace } from '../shell/workspace'

type BoardRef = { id: string; name: string; projectId: string }

/** What a board shows in, read again after it changed project: the lists, its own page and Home. */
const refresh = (workspaceId: string, boardId: string) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.overview(workspaceId) }),
    queryClient.invalidateQueries({ queryKey: keys.board(boardId) }),
    queryClient.invalidateQueries({ queryKey: keys.home(workspaceId) }),
  ])

/**
 * A board to another project of its workspace, with its columns, cards and labels: last there. The
 * notice's «Deshacer» puts it back where it was in its old project (boards have no history).
 */
export function MoveBoardDialog({ open, onOpenChange, board }: { open: boolean; onOpenChange: (open: boolean) => void; board: BoardRef }) {
  const { t } = useTranslation('boards')
  const { workspaceId, overview } = useWorkspace()
  const projects = overview?.projects ?? []
  const others = projects.filter((p) => p.id !== board.projectId)
  /** Moving: a second click waits. */
  const [busy, setBusy] = useState(false)

  async function move(projectId: string, name: string) {
    const index = projects.find((p) => p.id === board.projectId)?.boards.findIndex((b) => b.id === board.id) ?? -1
    setBusy(true)
    try {
      await patch(`/boards/${board.id}`, { projectId })
      await refresh(workspaceId, board.id)
      onOpenChange(false)
      toast.success(t('toProject.moved', { project: name }), {
        action: {
          label: t('actions.undo'),
          onClick: () =>
            void patch(`/boards/${board.id}`, { projectId: board.projectId, ...(index >= 0 && { index }) })
              .then(() => refresh(workspaceId, board.id))
              .catch((error: unknown) => toast.error(errorMessage(error))),
        },
      })
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t('toProject.title')} description={t('toProject.description', { name: board.name })}>
      {others.length === 0 ? (
        <p className="text-[13.5px] text-ink-3">{t('toProject.empty')}</p>
      ) : (
        <div className="flex max-h-[50vh] flex-col gap-0.5 overflow-y-auto">
          {others.map((p) => (
            <button key={p.id} type="button" disabled={busy} onClick={() => void move(p.id, p.name)} className="flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-start text-[13.5px] hover:bg-hover disabled:opacity-60">
              <span aria-hidden>
                <ProjectGlyph color={p.color} className="size-[18px] text-[10.5px]">
                  {monogram(p.name)}
                </ProjectGlyph>
              </span>
              <span dir="auto" className="truncate font-medium">{p.name}</span>
            </button>
          ))}
        </div>
      )}
    </Dialog>
  )
}
