import type { BoardDTO, CardSummaryDTO } from '@orqevio/shared'
import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { setCompleted } from '../src/features/boards/completed'
import { keys } from '../src/lib/queries'

// A card ticked off shows at once on its board, then is saved: one save at a time, so ticking it and
// unticking it quickly never leaves the server with the first of the two.

const summary = (completed: boolean) => ({ id: 'c1', boardId: 'b1', completed }) as CardSummaryDTO
const board = (): BoardDTO =>
  ({ id: 'b1', projectId: 'p1', workspaceId: 'w1', name: 'Obras', project: { id: 'p1', name: 'Casa', color: 'tomato' }, columns: [], cards: [summary(false)], labels: [], labelCards: {} }) as BoardDTO

function server() {
  const sent: boolean[] = []
  const answers: Array<() => void> = []
  const send = (value: boolean) =>
    new Promise<CardSummaryDTO>((resolve) => {
      sent.push(value)
      answers.push(() => resolve(summary(value)))
    })
  /** Answers the oldest save still waiting, once the code has had its turn. */
  const answer = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
    answers.shift()!()
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  return { sent, send, answer }
}

const ticked = (client: QueryClient) => client.getQueryData<BoardDTO>(keys.board('b1'))!.cards[0]!.completed

describe('ticking a card off', () => {
  it('shows at once, and saves it', async () => {
    const client = new QueryClient()
    client.setQueryData(keys.board('b1'), board())
    const { sent, send, answer } = server()
    const done = setCompleted(client, { id: 'c1', boardId: 'b1' }, true, send)
    expect(ticked(client)).toBe(true)
    await answer()
    await done
    expect(sent).toEqual([true])
    expect(ticked(client)).toBe(true)
  })

  it('ticked and unticked before the first save is done: the last one is saved after it', async () => {
    const client = new QueryClient()
    client.setQueryData(keys.board('b1'), board())
    const { sent, send, answer } = server()
    const first = setCompleted(client, { id: 'c1', boardId: 'b1' }, true, send)
    await new Promise((resolve) => setTimeout(resolve, 0))
    await setCompleted(client, { id: 'c1', boardId: 'b1' }, false, send)
    expect(ticked(client)).toBe(false)
    expect(sent).toEqual([true])
    // The first answer doesn't bring the tick back: the untick is saved next.
    await answer()
    expect(ticked(client)).toBe(false)
    expect(sent).toEqual([true, false])
    await answer()
    await first
    expect(ticked(client)).toBe(false)
  })

  it('back as it was before the first save is done: nothing more is saved', async () => {
    const client = new QueryClient()
    client.setQueryData(keys.board('b1'), board())
    const { sent, send, answer } = server()
    const first = setCompleted(client, { id: 'c1', boardId: 'b1' }, true, send)
    await new Promise((resolve) => setTimeout(resolve, 0))
    await setCompleted(client, { id: 'c1', boardId: 'b1' }, false, send)
    await setCompleted(client, { id: 'c1', boardId: 'b1' }, true, send)
    await answer()
    await first
    expect(sent).toEqual([true])
    expect(ticked(client)).toBe(true)
  })
})
