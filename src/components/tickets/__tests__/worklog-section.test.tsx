import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMockTicket } from '@/__tests__/utils/mocks'
import { WorklogSection } from '../worklog-section'

vi.mock('@/hooks/use-current-user', () => ({ useCurrentUser: () => ({ id: 'demo-user-1' }) }))
vi.mock('@/hooks/use-permissions', () => ({
  useMyPermissions: () => ({ data: { isSystemAdmin: true, permissions: [] } }),
}))
vi.mock('@/lib/demo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/demo')>()),
  isDemoMode: () => true,
}))
const ticket = createMockTicket({ id: 'myticket', projectId: 'p1', estimate: '2h' })
function mount() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <WorklogSection ticket={ticket} />
    </QueryClientProvider>,
  )
}
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
describe('demo ticket worklog', () => {
  it('creates, reloads, edits and deletes time entries, recalculating remaining time', async () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    })
    const first = mount()
    fireEvent.change(await screen.findByLabelText('Time spent'), { target: { value: '1h 15m' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log time' }))
    await screen.findByText(/Remaining: 45m/)
    first.unmount()
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByLabelText('Time spent'), { target: { value: '30m' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await screen.findByText(/Remaining: 1h 30m/)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull())
    expect(screen.getByText(/Remaining: 2h/)).toBeTruthy()
  })
})
