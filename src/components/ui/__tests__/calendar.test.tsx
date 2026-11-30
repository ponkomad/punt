import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Calendar } from '../calendar'

describe('Calendar', () => {
  it('starts weeks on Monday by default', () => {
    const { container } = render(<Calendar defaultMonth={new Date(2026, 10, 1)} />)

    const weekdays = Array.from(container.querySelectorAll('thead th[aria-label]')).map((header) =>
      header.getAttribute('aria-label'),
    )

    expect(weekdays).toEqual([
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ])
  })
})
