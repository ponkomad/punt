import { expect, it, vi } from 'vitest'
import { DELETE as removeTicket } from '@/app/api/projects/[projectId]/tickets/[ticketId]/route'
import { DELETE, GET, PUT } from '@/app/api/projects/[projectId]/tickets/[ticketId]/worklog/route'
import { POST as createTicket } from '@/app/api/projects/[projectId]/tickets/route'
import { db } from '@/lib/db'

const auth = vi.hoisted(() => ({ userId: '' }))
vi.mock('@/lib/auth-helpers', () => ({
  requireAuth: async () => ({ id: auth.userId }),
  requireMembership: async () => undefined,
  requirePermission: async () => true,
  requireProjectByKey: async (id: string) => id,
  requireTicketAccess: async () => true,
  requireTicketPermission: async () => true,
}))

it('persists time through corrections and ticket delete/undo with original authorship', async () => {
  vi.stubEnv('AUTH_SECRET', 'worklog-test-only')
  const project = await db.project.create({
    data: { key: crypto.randomUUID(), name: 'Worklog test' },
  })
  const user = await db.user.create({ data: { name: 'Worker', username: crypto.randomUUID() } })
  const other = await db.user.create({ data: { name: 'Reviewer', username: crypto.randomUUID() } })
  try {
    auth.userId = user.id
    const column = await db.column.create({
      data: { name: 'To Do', order: 0, projectId: project.id },
    })
    const ticketData = {
      title: 'Example',
      number: 1,
      order: 0,
      columnId: column.id,
      projectId: project.id,
    }
    const ticket = await db.ticket.create({ data: ticketData })
    const ctx = (id: string) => ({
      params: Promise.resolve({ projectId: project.id, ticketId: id }),
    })
    const context = ctx(ticket.id)
    const entry = { id: crypto.randomUUID(), minutes: 60, workedOn: '2026-12-01', note: 'Review' }
    const base = 'http://localhost/worklog'
    const req = (data: unknown, method = 'PUT') =>
      new Request(base, { method, body: JSON.stringify(data) })
    expect((await PUT(req(entry), context)).status).toBe(204)
    expect((await PUT(req({ ...entry, minutes: 75 }), context)).status).toBe(204)
    auth.userId = other.id
    expect((await PUT(req(entry), context)).status).toBe(404)
    expect((await DELETE(new Request(`${base}?id=${entry.id}`), context)).status).toBe(204)
    const rows = await (await GET(new Request(base), context)).json()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: entry.id, minutes: 75, author: { id: user.id } })
    const removed = await removeTicket(
      new Request(base, { method: 'DELETE', headers: { 'X-Punt-Undo': '1' } }),
      context,
    )
    expect(removed.status).toBe(200)
    const { worklogUndo } = await removed.json()
    const restore = (ticketId: string) =>
      createTicket(
        req(
          { title: 'Restored', columnId: column.id, worklogUndo: { id: worklogUndo, ticketId } },
          'POST',
        ),
        { params: Promise.resolve({ projectId: project.id }) },
      )
    auth.userId = user.id
    expect((await restore(ticket.id)).status).toBe(403)
    auth.userId = other.id
    expect((await restore('wrong-ticket')).status).toBe(403)
    const restored = await restore(ticket.id)
    expect(restored.status).toBe(201)
    expect((await restored.json()).id).toBe(ticket.id)
    expect((await restore(ticket.id)).status).toBe(403)
    expect(await db.worklog.findUnique({ where: { id: entry.id } })).toMatchObject({
      ticketId: ticket.id,
      minutes: 75,
      authorId: user.id,
    })
    auth.userId = user.id
    await DELETE(new Request(`${base}?id=${entry.id}`), context)
    expect(await db.worklog.count({ where: { id: entry.id } })).toBe(0)
  } finally {
    await db.project.delete({ where: { id: project.id } })
    await db.user.deleteMany({ where: { id: { in: [user.id, other.id] } } })
    vi.unstubAllEnvs()
  }
})
