import { describe, expect, it } from 'vitest'
import { createMockTicket } from '@/__tests__/utils/mocks'
import { ticketTree } from '../ticket-tree'

const child = createMockTicket({ id: 'child', parentId: 'epic' })
const leaf = createMockTicket({ id: 'leaf', parentId: 'child' })
const epic = createMockTicket({ id: 'epic', parentId: null })
const orphan = createMockTicket({ id: 'orphan', parentId: 'outside' })

describe('ticket tree', () => {
  it('keeps section roots in order and nests multiple generations', () => {
    const rows = ticketTree([leaf, orphan, child, epic], new Set())
    expect(rows.map(({ ticket, depth }) => [ticket.id, depth])).toEqual([
      ['orphan', 0],
      ['epic', 0],
      ['child', 1],
      ['leaf', 2],
    ])
  })
  it('hides all descendants of a collapsed row', () => {
    expect(ticketTree([leaf, child, epic], new Set(['epic'])).map((r) => r.ticket.id)).toEqual([
      'epic',
    ])
  })
  it('renders each ticket once even if imported data has a cycle', () => {
    expect(
      ticketTree([child, { ...epic, parentId: child.id }], new Set()).map((r) => r.ticket.id),
    ).toEqual(['child', 'epic'])
  })
})
