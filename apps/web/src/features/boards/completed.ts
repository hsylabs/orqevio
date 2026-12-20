import type { BoardDTO, CardDetailDTO, CardSummaryDTO } from '@orqevio/shared'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { toast } from 'sonner'
import { errorMessage, patch } from '../../lib/api'
import { keys } from '../../lib/queries'

/**
 * Ticks a card off, or back: at once on its board and in its sheet, then saved. If saving fails,
 * both go back to what the server holds.
 */
export function useSetCompleted() {
  const queryClient = useQueryClient()
  return useCallback(async (card: Pick<CardSummaryDTO, 'id' | 'boardId'>, completed: boolean) => {
    const show = (value: boolean) => {
      queryClient.setQueryData<BoardDTO>(keys.board(card.boardId), (prev) =>
        prev ? { ...prev, cards: prev.cards.map((c) => (c.id === card.id ? { ...c, completed: value } : c)) } : prev,
      )
      queryClient.setQueryData<CardDetailDTO>(keys.card(card.id), (prev) => (prev ? { ...prev, completed: value } : prev))
    }
    show(completed)
    try {
      show((await patch<CardSummaryDTO>(`/cards/${card.id}`, { completed })).completed)
    } catch (error) {
      toast.error(errorMessage(error))
      void queryClient.invalidateQueries({ queryKey: keys.board(card.boardId) })
      void queryClient.invalidateQueries({ queryKey: keys.card(card.id) })
    }
  }, [queryClient])
}
