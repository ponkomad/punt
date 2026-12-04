import type { TicketWithRelations } from '@/types'

export function ticketTree(tickets: TicketWithRelations[], collapsed: ReadonlySet<string>) {
  const ids = new Set(tickets.map((ticket) => ticket.id))
  const children = new Map<string, TicketWithRelations[]>()
  const roots: TicketWithRelations[] = []
  for (const ticket of tickets) {
    if (!ticket.parentId || !ids.has(ticket.parentId)) {
      roots.push(ticket)
    } else {
      const siblings = children.get(ticket.parentId) ?? []
      siblings.push(ticket)
      children.set(ticket.parentId, siblings)
    }
  }
  const rows: { ticket: TicketWithRelations; depth: number; hasChildren: boolean }[] = []
  const visited = new Set<string>()
  function visit(ticket: TicketWithRelations, depth: number, visible: boolean) {
    if (visited.has(ticket.id)) return
    visited.add(ticket.id)
    const nested = children.get(ticket.id) ?? []
    if (visible) rows.push({ ticket, depth, hasChildren: nested.length > 0 })
    for (const child of nested) visit(child, depth + 1, visible && !collapsed.has(ticket.id))
  }
  for (const root of roots) visit(root, 0, true)
  // Keep malformed legacy cycles visible even when none of their members is a root.
  for (const ticket of tickets) if (!visited.has(ticket.id)) visit(ticket, 0, true)
  return rows
}
