'use client'

import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useMemo, useState } from 'react'
import { ticketTree } from '@/lib/ticket-tree'
import { useBacklogStore } from '@/stores/backlog-store'
import { DropIndicator } from './drop-indicator'
import { TicketTableHeader } from './ticket-table-header'
import { TicketTableRow } from './ticket-table-row'
import type { TicketTableProps } from './types'

/**
 * Unified ticket table component.
 * Used by SprintSection (and the backlog page).
 * Handles rendering tickets in a table with drag-and-drop support.
 *
 * Note: This component does not include a DndContext - the parent must provide one.
 */
export function TicketTable({
  context,
  tickets,
  columns,
  allTicketIds,
  draggingTicketIds = [],
  dropPosition = null,
  showHeader = true,
  sort,
  onToggleSort,
  onSetSort,
  enableColumnReorder = false,
  onHideColumn,
  reorderDisabled = false,
  overlayTicket,
}: TicketTableProps) {
  const visibleColumns = useMemo(() => columns.filter((c) => c.visible), [columns])
  const treeView = useBacklogStore((state) => state.groupByEpic)
  const [collapsed, setCollapsed] = useState(new Set<string>())
  const rows = useMemo(
    () =>
      treeView
        ? ticketTree(tickets, collapsed)
        : tickets.map((ticket) => ({ ticket, depth: 0, hasChildren: false })),
    [tickets, collapsed, treeView],
  )
  const ticketIds = useMemo(() => rows.map(({ ticket }) => ticket.id), [rows])
  function toggle(id: string) {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // Render overlay if provided (for DragOverlay)
  if (overlayTicket) {
    return (
      <TicketTableRow
        ticket={overlayTicket}
        context={context}
        columns={visibleColumns}
        allTicketIds={allTicketIds}
        isOverlay
      />
    )
  }

  return (
    <table className="w-full border-collapse table-fixed">
      {showHeader && (
        <TicketTableHeader
          columns={visibleColumns}
          sort={sort}
          onToggleSort={onToggleSort}
          onSetSort={onSetSort}
          enableColumnReorder={enableColumnReorder}
          onHideColumn={onHideColumn}
          allTicketIds={allTicketIds}
        />
      )}

      <SortableContext items={ticketIds} strategy={verticalListSortingStrategy}>
        <tbody>
          {rows.map(({ ticket, depth, hasChildren }, index) => {
            const isBeingDragged = draggingTicketIds.includes(ticket.id)
            // Show drop indicator before this ticket if this is the drop position
            // Don't show indicator on the dragged ticket itself
            const showIndicator = !isBeingDragged && index === dropPosition

            return (
              <TicketTableRow
                key={ticket.id}
                ticket={ticket}
                context={context}
                columns={visibleColumns}
                allTicketIds={treeView ? ticketIds : allTicketIds}
                tree={
                  treeView
                    ? { depth, hasChildren, expanded: !collapsed.has(ticket.id), toggle }
                    : undefined
                }
                isBeingDragged={isBeingDragged}
                showDropIndicator={showIndicator}
                draggingCount={draggingTicketIds.length}
                reorderDisabled={treeView || reorderDisabled}
              />
            )
          })}
          {/* Drop indicator at end of list */}
          {dropPosition !== null && dropPosition >= tickets.length && tickets.length > 0 && (
            <tr>
              <td colSpan={visibleColumns.length + 2} className="p-0">
                <DropIndicator itemCount={draggingTicketIds.length} />
              </td>
            </tr>
          )}
        </tbody>
      </SortableContext>
    </table>
  )
}
