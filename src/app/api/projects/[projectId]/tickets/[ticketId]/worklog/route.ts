import { NextResponse } from 'next/server'
import { z } from 'zod'
import { badRequestError, handleApiError, notFoundError, validationError } from '@/lib/api-utils'
import {
  requireAuth,
  requireMembership,
  requireProjectByKey,
  requireTicketAccess,
} from '@/lib/auth-helpers'
import { db } from '@/lib/db'
import { worklogInput } from '@/lib/worklog'

type Context = { params: Promise<{ projectId: string; ticketId: string }> }
const select = {
  id: true,
  minutes: true,
  workedOn: true,
  note: true,
  author: { select: { id: true, name: true } },
} as const

async function authorize(context: Context, editing: boolean) {
  const user = await requireAuth()
  const params = await context.params
  const projectId = await requireProjectByKey(params.projectId)
  await requireMembership(user.id, projectId)
  const ticket = await db.ticket.findFirst({
    where: { id: params.ticketId, projectId },
    select: { id: true, creatorId: true, assigneeId: true },
  })
  if (ticket && editing) await requireTicketAccess(user.id, projectId, ticket, 'edit')
  return { user, ticket }
}

export async function GET(_request: Request, context: Context) {
  try {
    const { ticket } = await authorize(context, false)
    if (!ticket) return notFoundError('Ticket')
    return NextResponse.json(
      await db.worklog.findMany({
        where: { ticketId: ticket.id },
        select,
        orderBy: [{ workedOn: 'desc' }, { createdAt: 'desc' }],
      }),
    )
  } catch (error) {
    return handleApiError(error, 'read ticket worklog')
  }
}

// A client-generated ID makes saves idempotent when a request is retried.
export async function PUT(request: Request, context: Context) {
  try {
    const { user, ticket } = await authorize(context, true)
    if (!ticket) return notFoundError('Ticket')
    const result = worklogInput
      .extend({ id: z.uuid() })
      .safeParse(await request.json().catch(() => null))
    if (!result.success) return validationError(result)
    const { id, ...data } = result.data
    const where = { id, ticketId: ticket.id, authorId: user.id }
    const saved = await db.$transaction(async (tx) => {
      await tx.worklog.createMany({ data: { ...where, ...data }, skipDuplicates: true })
      const updated = await tx.worklog.updateMany({ where, data })
      return updated.count === 1
    })
    return saved ? new Response(null, { status: 204 }) : notFoundError('Worklog entry')
  } catch (error) {
    return handleApiError(error, 'save worklog entry')
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    const { user, ticket } = await authorize(context, true)
    if (!ticket) return notFoundError('Ticket')
    const id = new URL(request.url).searchParams.get('id')
    if (!id || !z.uuid().safeParse(id).success) return badRequestError('Invalid worklog entry ID')
    await db.worklog.deleteMany({ where: { id, ticketId: ticket.id, authorId: user.id } })
    return new Response(null, { status: 204 })
  } catch (error) {
    return handleApiError(error, 'delete worklog entry')
  }
}
