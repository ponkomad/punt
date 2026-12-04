import { z } from 'zod'
import { parseEstimateMinutes } from './ticket-sort'

export function durationMinutes(input: string): number | null {
  const total = parseEstimateMinutes(input)
  return total !== null && Number.isSafeInteger(total) && total > 0 && total <= 2147483647
    ? total
    : null
}

export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!hours) return `${rest}m`
  return rest ? `${hours}h ${rest}m` : `${hours}h`
}

export const worklogInput = z.object({
  minutes: z.number().int().positive().max(2147483647),
  workedOn: z.iso.date(),
  note: z.string().trim().max(2000),
})

export type WorklogInput = z.infer<typeof worklogInput>
export interface WorklogEntry extends WorklogInput {
  id: string
  author: { id: string; name: string } | null
}
