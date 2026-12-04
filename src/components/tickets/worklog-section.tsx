'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useCurrentUser } from '@/hooks/use-current-user'
import { useMyPermissions } from '@/hooks/use-permissions'
import { apiFetch } from '@/lib/base-path'
import { demoStorage, isDemoMode } from '@/lib/demo'
import { PERMISSIONS } from '@/lib/permissions'
import { durationMinutes, formatMinutes, type WorklogEntry, type WorklogInput } from '@/lib/worklog'
import type { TicketWithRelations } from '@/types'

function newEntry() {
  return {
    id: crypto.randomUUID(),
    duration: '',
    workedOn: format(new Date(), 'yyyy-MM-dd'),
    note: '',
  }
}

export function WorklogSection({ ticket }: { ticket: TicketWithRelations }) {
  const user = useCurrentUser()
  const { data: rights } = useMyPermissions(ticket.projectId)
  const canLog =
    !!user &&
    !!rights &&
    (rights.isSystemAdmin ||
      rights.permissions.includes(PERMISSIONS.TICKETS_MANAGE_ANY) ||
      (ticket.creatorId === user.id &&
        rights.permissions.includes(PERMISSIONS.TICKETS_MANAGE_OWN)) ||
      (ticket.assigneeId === user.id &&
        rights.permissions.includes(PERMISSIONS.TICKETS_MANAGE_ASSIGNED)))
  const queryClient = useQueryClient()
  const key = ['worklog', ticket.projectId, ticket.id] as const
  const endpoint = `/api/projects/${ticket.projectId}/tickets/${ticket.id}/worklog`
  const query = useQuery<WorklogEntry[]>({
    queryKey: key,
    queryFn: async () => {
      if (isDemoMode()) return demoStorage.getWorklog(ticket.projectId, ticket.id)
      const response = await apiFetch(endpoint)
      if (!response.ok) throw new Error('Could not load the worklog.')
      return response.json()
    },
  })
  const [draft, setDraft] = useState(newEntry)
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data?: WorklogInput }) => {
      if (isDemoMode()) {
        demoStorage.saveWorklog(ticket.projectId, ticket.id, id, data)
        return
      }
      const response = data
        ? await apiFetch(endpoint, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, ...data }),
          })
        : await apiFetch(`${endpoint}?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Could not save the worklog change.')
    },
    onSuccess: async (_, { id }) => {
      if (id === draft.id) setDraft(newEntry())
      setConfirmRemove(null)
      await queryClient.invalidateQueries({ queryKey: key })
    },
  })
  if (query.isPending) return <p>Loading worklog…</p>
  if (query.isError) return <p role="alert">{query.error.message}</p>
  const total = query.data.reduce((sum, entry) => sum + entry.minutes, 0)
  const estimate = durationMinutes(ticket.estimate ?? '')
  const minutes = durationMinutes(draft.duration)
  const editing = query.data.some((entry) => entry.id === draft.id)
  return (
    <section aria-label="Worklog" className="space-y-4 text-sm">
      <p>
        Time logged: <strong>{formatMinutes(total)}</strong>
        {estimate !== null && (
          <>
            {' '}
            · Estimate: {ticket.estimate} · Remaining:{' '}
            {formatMinutes(Math.max(estimate - total, 0))}
          </>
        )}
      </p>
      {canLog && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (minutes && !mutation.isPending)
              mutation.mutate({
                id: draft.id,
                data: { minutes, workedOn: draft.workedOn, note: draft.note.trim() },
              })
          }}
        >
          <fieldset disabled={mutation.isPending} className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <label htmlFor={`worklog-duration-${ticket.id}`}>
                Time spent
                <Input
                  id={`worklog-duration-${ticket.id}`}
                  required
                  placeholder="1h 30m"
                  value={draft.duration}
                  onChange={(event) => setDraft({ ...draft, duration: event.target.value })}
                />
              </label>
              <label htmlFor={`worklog-date-${ticket.id}`}>
                Work date
                <Input
                  id={`worklog-date-${ticket.id}`}
                  required
                  type="date"
                  value={draft.workedOn}
                  onChange={(event) => setDraft({ ...draft, workedOn: event.target.value })}
                />
              </label>
            </div>
            {draft.duration && !minutes && (
              <p role="alert">Enter a duration such as 45m or 1h 30m.</p>
            )}
            <label htmlFor={`worklog-note-${ticket.id}`}>
              Description (optional)
              <Textarea
                id={`worklog-note-${ticket.id}`}
                maxLength={2000}
                value={draft.note}
                onChange={(event) => setDraft({ ...draft, note: event.target.value })}
              />
            </label>
            <Button type="submit" size="sm" disabled={!minutes || !draft.workedOn}>
              {editing ? 'Save changes' : 'Log time'}
            </Button>
            {editing && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(newEntry())}>
                Cancel edit
              </Button>
            )}
          </fieldset>
        </form>
      )}
      {mutation.isError && <p role="alert">{mutation.error.message}</p>}
      <ul className="space-y-3">
        {query.data.map((entry) => (
          <li key={entry.id} className="border-t border-border pt-2">
            <span>
              {entry.author?.name ?? 'Deleted user'} ·{' '}
              <time dateTime={entry.workedOn}>{entry.workedOn}</time> ·{' '}
              {formatMinutes(entry.minutes)}
            </span>
            {entry.note && <p className="whitespace-pre-wrap break-words">{entry.note}</p>}
            {canLog && entry.author?.id === user?.id && (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  type="button"
                  variant="ghost"
                  disabled={mutation.isPending}
                  onClick={() => {
                    setConfirmRemove(null)
                    setDraft({
                      id: entry.id,
                      duration: formatMinutes(entry.minutes),
                      workedOn: entry.workedOn,
                      note: entry.note,
                    })
                  }}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant="ghost"
                  disabled={mutation.isPending}
                  onClick={() =>
                    confirmRemove === entry.id
                      ? mutation.mutate({ id: entry.id })
                      : setConfirmRemove(entry.id)
                  }
                >
                  {confirmRemove === entry.id ? 'Confirm delete' : 'Delete'}
                </Button>
                {confirmRemove === entry.id && (
                  <Button
                    size="sm"
                    type="button"
                    variant="ghost"
                    onClick={() => setConfirmRemove(null)}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
