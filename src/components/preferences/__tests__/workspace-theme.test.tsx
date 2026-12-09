import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useWorkspaceTheme, WorkspaceThemeProvider } from '../workspace-theme'

const mocks = vi.hoisted(() => ({ id: 'one', demo: false, fetch: vi.fn() }))
vi.mock('@/hooks/use-current-user', () => ({ useCurrentUser: () => ({ id: mocks.id }) }))
vi.mock('@/lib/demo', () => ({ isDemoMode: () => mocks.demo }))
vi.mock('@/lib/base-path', () => ({ apiFetch: mocks.fetch }))

function Switch() {
  const { theme, canChange, setTheme, error } = useWorkspaceTheme()
  return (
    <>
      <button
        type="button"
        disabled={!canChange}
        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      >
        {theme}
      </button>
      {error && <span role="alert">Could not sync</span>}
    </>
  )
}

function workspace(client: QueryClient) {
  return (
    <QueryClientProvider client={client}>
      <WorkspaceThemeProvider>
        <Switch />
      </WorkspaceThemeProvider>
    </QueryClientProvider>
  )
}
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

describe('workspace theme', () => {
  beforeEach(() => {
    mocks.id = 'one'
    mocks.demo = false
    mocks.fetch.mockReset()
    const storage = new Map<string, string>()
    vi.mocked(localStorage.getItem).mockImplementation((key) => storage.get(key) ?? null)
    vi.mocked(localStorage.setItem).mockImplementation((key, value) => {
      storage.set(key, value)
    })
    document.documentElement.className = 'dark'
  })

  it('saves to the current account, restores after remount and changes on account switch', async () => {
    const accounts = new Map<string, boolean>()
    mocks.fetch.mockImplementation(async (url: string, init: RequestInit) => {
      expect(url).toBe('/api/me')
      if (init.method === 'PATCH') accounts.set(mocks.id, JSON.parse(String(init.body)).lightTheme)
      return Response.json({ lightTheme: accounts.get(mocks.id) ?? false })
    })
    const first = render(workspace(client()))
    await waitFor(() => expect(screen.getByRole('button')).toBeEnabled())
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(accounts.get('one')).toBe(true))
    first.unmount()
    const freshClient = client()
    const next = render(workspace(freshClient))
    await waitFor(() => expect(document.documentElement).toHaveClass('light'))
    mocks.id = 'two'
    next.rerender(workspace(freshClient))
    await waitFor(() => expect(document.documentElement).toHaveClass('dark'))
    expect(document.documentElement).not.toHaveClass('light')
  })

  it('restores the saved theme when updating fails', async () => {
    mocks.fetch
      .mockResolvedValueOnce(Response.json({ lightTheme: false }))
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
    render(workspace(client()))
    await waitFor(() => expect(screen.getByRole('button')).toBeEnabled())
    fireEvent.click(screen.getByRole('button'))
    await screen.findByRole('alert')
    expect(document.documentElement).toHaveClass('dark')
  })

  it('persists demo choices locally without the profile API', async () => {
    mocks.demo = true
    const first = render(workspace(client()))
    await waitFor(() => expect(screen.getByRole('button')).toBeEnabled())
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(localStorage.getItem('punt-demo-theme:one')).toBe('light'))
    first.unmount()
    render(workspace(client()))
    await waitFor(() => expect(document.documentElement).toHaveClass('light'))
    expect(mocks.fetch).not.toHaveBeenCalled()
  })
})
