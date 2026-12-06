import {redis} from '@devvit/web/server'

const firstDayKey = 'first-day'

export async function markFirstDay(day: number): Promise<void> {
  await redis.set(firstDayKey, `${day}`, {nx: true})
}

export async function bootNumber(day: number): Promise<number> {
  const first = Number((await redis.get(firstDayKey)) ?? day)
  return Math.max(1, day - first + 1)
}
