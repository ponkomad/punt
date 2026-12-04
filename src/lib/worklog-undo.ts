import { z } from 'zod'
import type { Prisma } from '@/generated/prisma'
import { worklogInput } from './worklog'

const entriesSchema = z.array(
  worklogInput.extend({
    id: z.string(),
    authorId: z.string().nullable(),
    createdAt: z.iso.datetime(),
  }),
)

// Consume the server snapshot in the same transaction that recreates its original ticket.
export async function takeWorklogUndo(
  tx: Prisma.TransactionClient,
  id: string,
  ticketId: string,
  projectId: string,
  userId: string,
) {
  const snapshot = await tx.worklogUndo.findFirst({
    where: { id, ticketId, projectId, userId, expiresAt: { gt: new Date() } },
  })
  if (!snapshot) throw new Error('Forbidden: Invalid or expired worklog undo')
  await tx.worklogUndo.delete({ where: { id } })
  const entries = entriesSchema.parse(snapshot.entries)
  const authors = await tx.user.findMany({
    where: { id: { in: entries.flatMap((e) => (e.authorId ? [e.authorId] : [])) } },
    select: { id: true },
  })
  const ids = new Set(authors.map((a) => a.id))
  return entries.map((entry) => ({
    ...entry,
    authorId: entry.authorId && ids.has(entry.authorId) ? entry.authorId : null,
  }))
}
