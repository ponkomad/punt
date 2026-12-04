import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET, PATCH } from '../route'

const mocks = vi.hoisted(() => ({ find: vi.fn(), update: vi.fn(), auth: vi.fn(), emit: vi.fn() }))
vi.mock('@/lib/db', () => ({ db: { user: { findUnique: mocks.find, update: mocks.update } } }))
vi.mock('@/lib/auth-helpers', () => ({ requireAuth: mocks.auth }))
vi.mock('@/lib/demo/demo-config', () => ({ isDemoMode: () => false }))
vi.mock('@/lib/events', () => ({ projectEvents: { emitUserEvent: mocks.emit } }))

const request = (body: object) =>
  new Request('http://localhost/api/me', {
    method: 'PATCH',
    body: JSON.stringify(body),
  })

describe('account theme', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.auth.mockResolvedValue({ id: 'current' })
  })
  it('reads the preference for the signed-in user', async () => {
    mocks.find.mockResolvedValue({ id: 'current', lightTheme: true })
    expect(await (await GET()).json()).toMatchObject({ lightTheme: true })
    expect(mocks.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'current' },
        select: expect.objectContaining({ lightTheme: true }),
      }),
    )
  })
  it('updates only the current user and does not broadcast the preference', async () => {
    mocks.update.mockResolvedValue({ id: 'current', lightTheme: false })
    expect((await PATCH(request({ id: 'other', lightTheme: false }))).status).toBe(200)
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'current' }, data: { lightTheme: false } }),
    )
    expect(mocks.emit).not.toHaveBeenCalled()
  })
  it('rejects an invalid value before saving', async () => {
    expect((await PATCH(request({ lightTheme: 'true' }))).status).toBe(400)
    expect(mocks.update).not.toHaveBeenCalled()
  })
})
