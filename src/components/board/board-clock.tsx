'use client'

import { useEffect, useState } from 'react'

export function BoardClock() {
  const [now, setNow] = useState<Date | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      const date = new Date()
      setNow(date)
      timer = setTimeout(tick, 60_000 - (date.getTime() % 60_000))
    }
    tick()
    return () => clearTimeout(timer)
  }, [])

  return (
    now && (
      <time dateTime={now.toISOString()} className="text-sm text-zinc-400 tabular-nums">
        {now.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
      </time>
    )
  )
}
