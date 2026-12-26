import type { BoardDTO, TrashedDTO } from '@orqevio/shared'
import { Archive, ArchiveX, Trash, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../components/ui/Button'
import { useConfirm } from '../../components/ui/confirm'
import { EmptyState } from '../../components/ui/EmptyState'
import { Sheet, SheetClose } from '../../components/ui/Sheet'
import { del, errorMessage, post } from '../../lib/api'
import { keys, queryClient, useArchived } from '../../lib/queries'
import { CardView } from './CardItem'
import { toastTrashed, trashNote } from '../../lib/trash'

export function ArchivedPanel({ open, onOpenChange, board, onOpenCard }: { open: boolean; onOpenChange: (o: boolean) => void; board: BoardDTO; onOpenCard: (id: string) => void }) {
  const { t } = useTranslation(['boards', 'common'])
  const archived = useArchived(board.id, open)
  const shown = archived.data?.pages.flat()
  const total = board.columns.reduce((sum, c) => sum + c.archivedCards, 0)
  const confirm = useConfirm()
  const labels = new Map(board.labels.map((l) => [l.id, l]))
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.archived(board.id) }),
      queryClient.invalidateQueries({ queryKey: keys.board(board.id) }),
    ])

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t('archived.sheetTitle')} width="max-w-[420px]">
      <div className="flex h-[52px] shrink-0 items-center gap-2 border-b border-line px-4">
        <Archive className="size-4 text-ink-3" />
        <h2 className="text-[14px] font-semibold">{t('archived.heading')}</h2>
        <SheetClose asChild>
          <Button variant="ghost" size="sm" iconOnly icon={<X />} aria-label={t('common:actions.close')} className="ms-auto" />
        </SheetClose>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {shown?.length === 0 && (
          <EmptyState icon={<Archive />} title={t('archived.emptyTitle')}>
            {t('archived.emptyBody')}
          </EmptyState>
        )}
        <ul className="flex flex-col gap-3">
          {shown?.map((card) => (
            <li key={card.id} className="list-none">
              <button type="button" className="block w-full text-start" onClick={() => onOpenCard(card.id)}>
                <CardView card={card} labels={labels} />
              </button>
              <div className="mt-1.5 flex gap-1">
                <Button
                  size="xs"
                  variant="ghost"
                  icon={<ArchiveX />}
                  onClick={async () => {
                    try {
                      await post(`/cards/${card.id}/restore`)
                      await refresh()
                    } catch (error) {
                      toast.error(errorMessage(error))
                    }
                  }}
                >
                  {t('actions.restore')}
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  icon={<Trash />}
                  className="hover:text-danger"
                  onClick={async () => {
                    if (!(await confirm({ title: t('archived.deleteConfirm', { title: card.title }), description: trashNote(), confirmLabel: t('actions.delete'), danger: true }))) return
                    try {
                      const trashed = await del<TrashedDTO>(`/cards/${card.id}`)
                      await refresh()
                      toastTrashed(t('sheet.deleted'), trashed)
                    } catch (error) {
                      toast.error(errorMessage(error))
                    }
                  }}
                >
                  {t('actions.delete')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
        {archived.hasNextPage && (
          <div className="mt-4 flex items-center justify-between gap-3 text-[12.5px] text-ink-3">
            <span>{t('archived.showing', { shown: shown?.length ?? 0, total: Math.max(total, shown?.length ?? 0) })}</span>
            <Button size="sm" variant="secondary" loading={archived.isFetchingNextPage} onClick={() => void archived.fetchNextPage()}>
              {t('archived.loadMore')}
            </Button>
          </div>
        )}
      </div>
    </Sheet>
  )
}
