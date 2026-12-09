import { describe, expect, it } from 'vitest'
import { createMockTicket } from '@/__tests__/utils/mocks'
import { useBacklogStore } from '@/stores/backlog-store'
import { filterTickets, getEpicTicketIds } from '../filter-tickets'

const epic = createMockTicket({ type: 'epic', id: 'epic-a' })
const story = createMockTicket({ id: 'story', type: 'story', parentId: epic.id })
const subtask = createMockTicket({ id: 'subtask', type: 'subtask', parentId: story.id })
const other = createMockTicket({ id: 'unrelated' })
const project = [subtask, other, epic, story]
const options = {
  ...useBacklogStore.getState(),
  projectKey: 'TEST',
  filterByEpic: epic.id,
  showSubtasks: true,
}

describe('epic filter', () => {
  it('includes the epic and all descendants in their original list order', () => {
    expect(filterTickets(project, options)).toEqual([subtask, epic, story])
  })
  it('resolves parents in other sections and combines with the existing filters', () => {
    expect(filterTickets([subtask, other], options, project)).toEqual([subtask])
    expect(filterTickets([subtask, other], { ...options, showSubtasks: false }, project)).toEqual(
      [],
    )
  })
  it('ignores a deleted epic or a selection from a different project', () => {
    expect(filterTickets([other], options)).toEqual([other])
    expect(filterTickets(project, { ...options, filterByEpic: null })).toEqual(project)
  })
  it('terminates on cyclic historical parent data', () => {
    expect(getEpicTicketIds([{ ...epic, parentId: subtask.id }, story, subtask], epic.id)).toEqual(
      new Set([epic.id, story.id, subtask.id]),
    )
  })
  it('clears the epic when resetting filters', () => {
    useBacklogStore.getState().setFilterByEpic(epic.id)
    useBacklogStore.getState().clearFilters()
    expect(useBacklogStore.getState().filterByEpic).toBeNull()
  })
})
