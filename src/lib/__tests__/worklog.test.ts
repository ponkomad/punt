import { describe, expect, it } from 'vitest'
import { durationMinutes, formatMinutes, worklogInput } from '../worklog'

describe('ticket time tracking', () => {
  it.each([
    ['25m', 25],
    ['2h 15m', 135],
    ['1w 2d 3h', 3540],
    ['1d', 480],
    ['1.5d', 720],
  ])('parses %s', (value, minutes) => {
    expect(durationMinutes(String(value))).toBe(minutes)
  })
  it.each(['', '0h', '-1h', '1h junk', '1h30', '99999999999999w'])('rejects %s', (value) => {
    expect(durationMinutes(value)).toBeNull()
  })
  it('formats duration totals', () => {
    expect(formatMinutes(125)).toBe('2h 5m')
  })
  it('validates minutes and date on the server', () => {
    expect(worklogInput.safeParse({ minutes: -1, workedOn: '2026-11-01', note: '' }).success).toBe(
      false,
    )
    expect(worklogInput.safeParse({ minutes: 90, workedOn: '2026-02-30', note: '' }).success).toBe(
      false,
    )
  })
})
