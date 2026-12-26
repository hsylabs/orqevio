import type { BoardRefDTO, PageNodeDTO, TrashedDTO } from '@orqevio/shared'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { useConfirm } from '../../components/ui/confirm'
import { usePrompt } from '../../components/ui/prompt'
import { del, errorMessage, patch, post } from '../../lib/api'
import { keys, queryClient } from '../../lib/queries'
import { toastTrashed, trashNote } from '../../lib/trash'
import { refocusRow } from './row-focus'

/** Shared flows to create, rename and delete, used by the sidebar, the project page, the rows of every list and the palette. */
export function useStructureActions(workspaceId: string) {
  const { t } = useTranslation(['shell', 'common'])
  const navigate = useNavigate()
  const prompt = usePrompt()
  const confirm = useConfirm()
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.overview(workspaceId) })
  /**
   * A page renamed, given another icon or deleted: wherever it shows, its own page and its parent's
   * list of subpages included. One deleted (`gone`) is not asked for again: it isn't there.
   */
  const refreshPages = (gone?: string) =>
    Promise.all([
      refresh(),
      queryClient.invalidateQueries({ queryKey: keys.home(workspaceId) }),
      queryClient.invalidateQueries({ queryKey: ['page'], predicate: (query) => query.queryKey[1] !== gone }),
    ])

  return {
    async createBoard(projectId: string) {
      const name = await prompt({ title: t('actions.newBoard.title'), label: t('actions.newBoard.label'), placeholder: t('actions.newBoard.placeholder'), confirmLabel: t('actions.newBoard.confirm'), maxLength: 80 })
      if (!name) return
      try {
        const board = await post<BoardRefDTO>(`/projects/${projectId}/boards`, { name })
        await refresh()
        navigate(`/w/${workspaceId}/b/${board.id}`)
      } catch (error) {
        toast.error(errorMessage(error))
      }
    },
    async createPage(projectId: string, parentId: string | null = null) {
      try {
        const page = await post<PageNodeDTO>(`/projects/${projectId}/pages`, { title: '', parentId })
        await refresh()
        navigate(`/w/${workspaceId}/d/${page.id}`, { state: { focusTitle: true } })
      } catch (error) {
        toast.error(errorMessage(error))
      }
    },
    async renamePage(page: { id: string; title: string }) {
      const title = await prompt({ title: t('actions.renamePage.title'), label: t('actions.renamePage.label'), initialValue: page.title, maxLength: 200 })
      if (!title || title === page.title) return
      try {
        await patch(`/pages/${page.id}`, { title })
        await refreshPages()
      } catch (error) {
        toast.error(errorMessage(error))
      }
    },
    async setPageIcon(page: { id: string }, icon: string | null) {
      try {
        await patch(`/pages/${page.id}`, { icon })
        await refreshPages()
      } catch (error) {
        toast.error(errorMessage(error))
      }
    },
    /** Moves a project to the documentation list, or back. */
    async markDocumentation(project: { id: string }, documentation: boolean) {
      refocusRow(project.id)
      try {
        await patch(`/projects/${project.id}`, { documentation })
        await refresh()
      } catch (error) {
        toast.error(errorMessage(error))
      }
    },
    async renameBoard(board: { id: string; name: string }) {
      const name = await prompt({ title: t('actions.renameBoard.title'), label: t('actions.renameBoard.label'), initialValue: board.name, maxLength: 80 })
      if (!name || name === board.name) return
      try {
        await patch(`/boards/${board.id}`, { name })
        await Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: keys.board(board.id) })])
      } catch (error) {
        toast.error(errorMessage(error))
      }
    },
    /** `leave`: where to go once it is deleted, before anything is read again (the open board, say, which is gone). */
    async deleteBoard(board: { id: string; name: string }, leave?: () => void) {
      const ok = await confirm({
        title: t('actions.deleteBoard.title', { name: board.name }),
        description: `${t('actions.deleteBoard.body')} ${trashNote()}`,
        confirmLabel: t('actions.deleteBoard.confirm'),
        danger: true,
      })
      if (!ok) return false
      let trashed: TrashedDTO
      try {
        trashed = await del<TrashedDTO>(`/boards/${board.id}`)
      } catch (error) {
        toast.error(errorMessage(error))
        return false
      }
      leave?.()
      await refresh()
      toastTrashed(t('actions.deleteBoard.done'), trashed)
      return true
    },
    /** `leave`: where to go once it is deleted, before anything is read again (the open page, say, which is gone). */
    async deletePage(page: { id: string; title: string }, leave?: () => void) {
      const ok = await confirm({
        title: t('actions.deletePage.title', { name: page.title || t('common:untitled') }),
        description: `${t('actions.deletePage.body')} ${trashNote()}`,
        confirmLabel: t('actions.deletePage.confirm'),
        danger: true,
      })
      if (!ok) return false
      let trashed: TrashedDTO
      try {
        trashed = await del<TrashedDTO>(`/pages/${page.id}`)
      } catch (error) {
        toast.error(errorMessage(error))
        return false
      }
      leave?.()
      await refreshPages(page.id)
      toastTrashed(t('actions.deletePage.done'), trashed)
      return true
    },
    async deleteProject(project: { id: string; name: string }) {
      const ok = await confirm({
        title: t('actions.deleteProject.title', { name: project.name }),
        description: `${t('actions.deleteProject.body')} ${trashNote()}`,
        confirmLabel: t('actions.deleteProject.confirm'),
        danger: true,
      })
      if (!ok) return false
      let trashed: TrashedDTO
      try {
        trashed = await del<TrashedDTO>(`/projects/${project.id}`)
      } catch (error) {
        toast.error(errorMessage(error))
        return false
      }
      await refresh()
      navigate(`/w/${workspaceId}`)
      toastTrashed(t('actions.deleteProject.done'), trashed)
      return true
    },
  }
}
