import type { BoardDTO } from '@orqevio/shared'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Columns3, SquareKanban, Tag } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Phrases } from '../../components/Phrases'
import { Dialog } from '../../components/ui/Dialog'
import { errorMessage, get, post } from '../../lib/api'
import { keys, queryClient } from '../../lib/queries'
import { useWorkspace } from '../shell/workspace'

const ROW = 'flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-start text-[13.5px] hover:bg-hover focus-visible:bg-hover disabled:opacity-40'

/**
 * A card to another board of the workspace: first the board, by project, then its column, at the
 * end of which it goes. Once it is there, the open sheet follows it, as when an agent moves it.
 */
export function MoveCardDialog({ open, onOpenChange, card }: { open: boolean; onOpenChange: (open: boolean) => void; card: { id: string; boardId: string; labelIds: string[] } }) {
  const { t } = useTranslation('boards')
  const { workspaceId, overview } = useWorkspace()
  const [boardId, setBoardId] = useState<string | null>(null)
  const [moving, setMoving] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  // Where the focus goes once the next step is shown: its first column, or the board gone back to.
  const focusNext = useRef<{ column: true } | { board: string } | null>(null)
  const target = useQuery({ queryKey: keys.board(boardId ?? ''), queryFn: ({ signal }) => get<BoardDTO>(`/boards/${boardId}`, signal), enabled: open && boardId !== null })
  const projects = (overview?.projects ?? []).map((p) => ({ ...p, boards: p.boards.filter((b) => b.id !== card.boardId) })).filter((p) => p.boards.length > 0)
  const chosen = projects.flatMap((p) => p.boards).find((b) => b.id === boardId)

  useEffect(() => {
    const want = focusNext.current
    if (!want || !list.current) return
    const element =
      'board' in want ? list.current.querySelector<HTMLElement>(`[data-board="${want.board}"]`) : (list.current.querySelector<HTMLElement>('[data-column]') ?? (target.data ? list.current.querySelector<HTMLElement>('[data-back]') : null))
    if (!element) return
    element.focus()
    focusNext.current = null
  })

  function pick(id: string) {
    focusNext.current = { column: true }
    setBoardId(id)
  }

  function back() {
    if (boardId) focusNext.current = { board: boardId }
    setBoardId(null)
  }

  function close(next: boolean) {
    if (!next) setBoardId(null)
    onOpenChange(next)
  }

  async function move(to: string, columnId: string) {
    setMoving(true)
    try {
      await post(`/cards/${card.id}/move`, { columnId, index: 100_000 })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.board(card.boardId) }),
        queryClient.invalidateQueries({ queryKey: keys.board(to) }),
        queryClient.invalidateQueries({ queryKey: keys.overview(workspaceId) }),
        // Read again, it says its new board, and the sheet goes there.
        queryClient.invalidateQueries({ queryKey: keys.card(card.id) }),
      ])
      toast.success(t('moveBoard.moved', { board: chosen?.name ?? '' }))
      close(false)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setMoving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={close} title={t('moveBoard.title')} description={boardId ? t('moveBoard.pickColumn') : t('moveBoard.pickBoard')}>
      {card.labelIds.length > 0 && (
        <p className="mb-3 flex items-start gap-2 rounded-[9px] bg-sunken px-3 py-2 text-[12.5px] text-ink-2">
          <Tag className="mt-0.5 size-3.5 shrink-0 text-ink-3" />
          {t('moveBoard.labels')}
        </p>
      )}
      <div ref={list} className="flex max-h-[50vh] flex-col gap-0.5 overflow-y-auto">
        {boardId === null ? (
          projects.length === 0 ? (
            <p className="px-2.5 py-6 text-center text-[13.5px] text-ink-3">{t('moveBoard.none')}</p>
          ) : (
            projects.map((project) => (
              <section key={project.id} aria-label={project.name}>
                <h3 className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">
                  <Phrases text={project.name} />
                </h3>
                {project.boards.map((board) => (
                  <button key={board.id} type="button" data-board={board.id} className={ROW} onClick={() => pick(board.id)}>
                    <SquareKanban className="size-4 shrink-0 text-ink-3" />
                    <span dir="auto" className="min-w-0 truncate font-medium">{board.name}</span>
                  </button>
                ))}
              </section>
            ))
          )
        ) : (
          <>
            <button type="button" data-back className={`${ROW} text-ink-2`} onClick={back}>
              <ArrowLeft className="size-4 shrink-0 text-ink-3 rtl:rotate-180" />
              <span className="min-w-0 truncate">{t('moveBoard.back')}</span>
            </button>
            <h3 className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">{chosen?.name}</h3>
            {target.isPending ? (
              <div className="skeleton mx-2.5 my-2 h-8" aria-busy="true" />
            ) : target.isError ? (
              <p className="px-2.5 py-2 text-[13.5px] text-danger">{errorMessage(target.error)}</p>
            ) : target.data.columns.length === 0 ? (
              <p className="px-2.5 py-2 text-[13.5px] text-ink-3">{t('moveBoard.noColumns')}</p>
            ) : (
              target.data.columns.map((column) => (
                <button key={column.id} type="button" data-column className={ROW} disabled={moving} onClick={() => void move(target.data.id, column.id)}>
                  <Columns3 className="size-4 shrink-0 text-ink-3" />
                  <span dir="auto" className="min-w-0 truncate">{column.name}</span>
                </button>
              ))
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}
