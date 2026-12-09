import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DELETE, GET, PUT } from '../route'

const f = vi.hoisted(() => ({
  auth: vi.fn(),
  membership: vi.fn(),
  access: vi.fn(),
  ticket: vi.fn(),
  list: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}))
vi.mock('@/lib/auth-helpers', () => ({
  requireAuth: f.auth,
  requireMembership: f.membership,
  requireTicketAccess: f.access,
  requireProjectByKey: async () => 'project-a',
}))
vi.mock('@/lib/db', () => ({
  db: {
    ticket: { findFirst: f.ticket },
    worklog: { findMany: f.list, deleteMany: f.remove },
    $transaction: (fn: (tx: unknown) => unknown) =>
      fn({ worklog: { createMany: f.create, updateMany: f.update } }),
  },
}))
const id = 'ba63ea48-803b-4408-8d73-dc352810afca'
const context = { params: Promise.resolve({ projectId: 'project-a', ticketId: 'ticket-a' }) }
const body = { id, minutes: 90, workedOn: '2026-11-30', note: 'Review' }
const url = `http://localhost/api/worklog?id=${id}`
const put = (data: unknown = body) =>
  PUT(new Request(url, { method: 'PUT', body: JSON.stringify(data) }), context)
describe('ticket worklog API', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    f.auth.mockResolvedValue({ id: 'user-a' })
    f.ticket.mockResolvedValue({ id: 'ticket-a', creatorId: 'creator', assigneeId: 'user-a' })
    f.update.mockResolvedValue({ count: 1 })
  })
  it('reads only after project membership and ticket scope have been checked', async () => {
    f.list.mockResolvedValue([])
    expect((await GET(new Request(url), context)).status).toBe(200)
    expect(f.membership).toHaveBeenCalledWith('user-a', 'project-a')
    expect(f.ticket).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'ticket-a', projectId: 'project-a' } }),
    )
    expect(f.list).toHaveBeenCalledWith(
      expect.objectContaining({ where: { ticketId: 'ticket-a' } }),
    )
  })
  it('denies nonmembers before querying entries', async () => {
    f.membership.mockRejectedValue(new Error('Forbidden: members only'))
    expect((await GET(new Request(url), context)).status).toBe(403)
    expect(f.list).not.toHaveBeenCalled()
  })
  it('denies a ticket from a different project', async () => {
    f.ticket.mockResolvedValue(null)
    expect((await put()).status).toBe(404)
    expect(f.create).not.toHaveBeenCalled()
  })
  it('requires ticket edit permission to record work', async () => {
    f.access.mockRejectedValue(new Error('Forbidden: ticket edit required'))
    expect((await put()).status).toBe(403)
    expect(f.create).not.toHaveBeenCalled()
  })
  it('rejects invalid duration', async () => {
    expect((await put({ ...body, minutes: 0 })).status).toBe(400)
    expect(f.create).not.toHaveBeenCalled()
  })
  it('scopes a retry or update to its author and ticket', async () => {
    expect((await put({ ...body, authorId: 'someone-else' })).status).toBe(204)
    const scope = { id, authorId: 'user-a', ticketId: 'ticket-a' }
    expect(f.create).toHaveBeenCalledWith({ data: { ...body, ...scope }, skipDuplicates: true })
    expect(f.update).toHaveBeenCalledWith({
      where: scope,
      data: { minutes: 90, workedOn: body.workedOn, note: 'Review' },
    })
    f.update.mockResolvedValue({ count: 0 })
    expect((await put()).status).toBe(404)
  })
  it('only deletes the current author’s entry on this ticket', async () => {
    expect((await DELETE(new Request(url), context)).status).toBe(204)
    expect(f.remove).toHaveBeenCalledWith({
      where: { id, authorId: 'user-a', ticketId: 'ticket-a' },
    })
  })
})
