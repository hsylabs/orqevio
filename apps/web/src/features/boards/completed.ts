import type { BoardDTO, CardDetailDTO, CardSummaryDTO } from '@orqevio/shared'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { toast } from 'sonner'
import { errorMessage, patch } from '../../lib/api'
import { keys } from '../../lib/queries'

/** The latest tick of each card: an answer to an earlier one, arriving after it, is left out. */
const latest = new Map<string, number>()

/**
 * Ticks a card off, or back: at once on its board and in its sheet, then saved. A reading of the
 * board or the card already on its way is called off, so it doesn't bring the tick back as it was.
 * If saving fails, both go back to what the server holds.
 */
export function useSetCompleted() {
  const queryClient = useQueryClient()
  return useCallback(
    async (card: Pick<CardSummaryDTO, 'id' | 'boardId'>, completed: boolean) => {
      const turn = (latest.get(card.id) ?? 0) + 1
      latest.set(card.id, turn)
      const show = (value: boolean) => {
        queryClient.setQueryData<BoardDTO>(keys.board(card.boardId), (prev) =>
          prev ? { ...prev, cards: prev.cards.map((c) => (c.id === card.id ? { ...c, completed: value } : c)) } : prev,
        )
        queryClient.setQueryData<CardDetailDTO>(keys.card(card.id), (prev) => (prev ? { ...prev, completed: value } : prev))
      }
      // Shown at once, and again once the readings are called off: that puts back what they started from.
      show(completed)
      await Promise.all([queryClient.cancelQueries({ queryKey: keys.board(card.boardId) }), queryClient.cancelQueries({ queryKey: keys.card(card.id) })])
      show(completed)
      try {
        const saved = await patch<CardSummaryDTO>(`/cards/${card.id}`, { completed })
        if (latest.get(card.id) === turn) show(saved.completed)
      } catch (error) {
        toast.error(errorMessage(error))
        void queryClient.invalidateQueries({ queryKey: keys.board(card.boardId) })
        void queryClient.invalidateQueries({ queryKey: keys.card(card.id) })
      }
    },
    [queryClient],
  )
}
