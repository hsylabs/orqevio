import { type AttachmentDTO, type SearchResultDTO, searchable } from '@orqevio/shared'
import { FileText, Search, SquareKanban } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Joined } from '../../components/Joined'
import { Dialog } from '../../components/ui/Dialog'
import { errorMessage, post } from '../../lib/api'
import { keys, queryClient, useSearch } from '../../lib/queries'
import type { UploadTarget } from '../docs/editor/Editor'
import { useWorkspace } from '../shell/workspace'

const ROW = 'flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-start text-[13.5px] hover:bg-hover focus-visible:bg-hover disabled:opacity-40'

/** Where a search result is: a card's project, board and column; a page's project. */
const whereIs = (r: SearchResultDTO) => (r.type === 'card' ? [r.projectName, r.boardName, r.columnName] : [r.projectName])

/**
 * A file to another card or page of the workspace, found by searching. Its link stays the same,
 * so a text that links it still works.
 */
export function MoveAttachmentDialog({ file, from, onClose, onMoved }: { file: AttachmentDTO; from: UploadTarget; onClose: () => void; onMoved: () => void }) {
  const { t } = useTranslation(['boards', 'common'])
  const { workspaceId } = useWorkspace()
  const [query, setQuery] = useState('')
  const [moving, setMoving] = useState(false)
  const search = useSearch(workspaceId, query)
  const found = searchable(query) ? (search.data ?? []).filter((r) => r.id !== from.id) : []
  const groups = [
    { type: 'card' as const, label: t('attachments.moveCards'), items: found.filter((r) => r.type === 'card') },
    { type: 'page' as const, label: t('attachments.movePages'), items: found.filter((r) => r.type === 'page') },
  ].filter((g) => g.items.length > 0)

  async function move(to: SearchResultDTO) {
    setMoving(true)
    try {
      await post(`/attachments/${file.id}/move`, to.type === 'card' ? { cardId: to.id } : { pageId: to.id })
      onMoved()
      await Promise.all(
        to.type === 'card'
          ? [queryClient.invalidateQueries({ queryKey: keys.card(to.id) }), to.boardId && queryClient.invalidateQueries({ queryKey: keys.board(to.boardId) })]
          : [queryClient.invalidateQueries({ queryKey: keys.page(to.id) })],
      )
      toast.success(t('attachments.moved', { name: file.filename, to: to.title || t('common:untitled') }))
      onClose()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setMoving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={t('attachments.moveTitle')} description={t('attachments.moveDescription', { name: file.filename })}>
      <div className="flex items-center gap-2 rounded-[10px] border border-line px-2.5 focus-within:border-accent">
        <Search className="size-4 shrink-0 text-ink-3" />
        <input
          autoFocus
          data-autofocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('attachments.moveSearch')}
          aria-label={t('attachments.moveSearch')}
          className="h-9 min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-ink-3"
        />
      </div>
      <div className="mt-2 flex max-h-[50vh] flex-col gap-0.5 overflow-y-auto" aria-busy={search.isFetching}>
        {!searchable(query) ? (
          <p className="px-2.5 py-6 text-center text-[13px] text-ink-3">{t('attachments.moveHint')}</p>
        ) : groups.length === 0 ? (
          !search.isFetching && <p className="px-2.5 py-6 text-center text-[13px] text-ink-3">{t('attachments.moveNone')}</p>
        ) : (
          groups.map((group) => (
            <section key={group.type} aria-label={group.label}>
              <h3 className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">{group.label}</h3>
              {group.items.map((r) => (
                <button key={r.id} type="button" className={ROW} disabled={moving} onClick={() => void move(r)}>
                  <span className="grid w-4 shrink-0 place-items-center text-[13px] text-ink-3">
                    {r.type === 'card' ? <SquareKanban className="size-4" /> : (r.icon ?? <FileText className="size-4" />)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span dir="auto" className="truncate font-medium">{r.title || t('common:untitled')}</span>
                    <span dir={whereIs(r).length > 1 ? undefined : 'auto'} className="truncate text-[12px] text-ink-3"><Joined parts={whereIs(r)} separator=" › " /></span>
                  </span>
                </button>
              ))}
            </section>
          ))
        )}
      </div>
    </Dialog>
  )
}
