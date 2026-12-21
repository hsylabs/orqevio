import type { BoardDTO, CardDetailDTO, CardSummaryDTO } from '@orqevio/shared'
import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { toast } from 'sonner'
import { errorMessage, patch } from '../../lib/api'
import { keys } from '../../lib/queries'

/** The tick each card is being saved with, and the one wanted last: one save at a time per card. */
const saving = new Map<string, { wanted: boolean }>()

/**
 * Ticks a card off, or back: at once on its board and in its sheet, then saved. A reading of the
 * board or the card already on its way is called off, so it doesn't bring the tick back as it was.
 * Ticked and unticked again before the first save is done, the last one is saved after it: two saves
 * at once could reach the server the other way round. If saving fails, both go back to what the
 * server holds.
 */
export async function setCompleted(
  queryClient: QueryClient,
  card: Pick<CardSummaryDTO, 'id' | 'boardId'>,
  completed: boolean,
  send = (value: boolean) => patch<CardSummaryDTO>(`/cards/${card.id}`, { completed: value }),
) {
  const show = (value: boolean) => {
    queryClient.setQueryData<BoardDTO>(keys.board(card.boardId), (prev) =>
      prev ? { ...prev, cards: prev.cards.map((c) => (c.id === card.id ? { ...c, completed: value } : c)) } : prev,
    )
    queryClient.setQueryData<CardDetailDTO>(keys.card(card.id), (prev) => (prev ? { ...prev, completed: value } : prev))
  }
  // Shown at once, and again once the readings are called off: that puts back what they started from.
  show(completed)
  const running = saving.get(card.id)
  if (running) {
    running.wanted = completed
    return
  }
  const state = { wanted: completed }
  saving.set(card.id, state)
  try {
    await Promise.all([queryClient.cancelQueries({ queryKey: keys.board(card.boardId) }), queryClient.cancelQueries({ queryKey: keys.card(card.id) })])
    show(state.wanted)
    let sent: boolean | null = null
    let saved = completed
    while (sent !== state.wanted) {
      sent = state.wanted
      saved = (await send(sent)).completed
    }
    show(saved)
  } catch (error) {
    toast.error(errorMessage(error))
    void queryClient.invalidateQueries({ queryKey: keys.board(card.boardId) })
    void queryClient.invalidateQueries({ queryKey: keys.card(card.id) })
  } finally {
    saving.delete(card.id)
  }
}

/** setCompleted with the app's own query client. */
export function useSetCompleted() {
  const queryClient = useQueryClient()
  return useCallback((card: Pick<CardSummaryDTO, 'id' | 'boardId'>, completed: boolean) => setCompleted(queryClient, card, completed), [queryClient])
}
