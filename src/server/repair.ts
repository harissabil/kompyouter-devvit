import {reddit, redis} from '@devvit/web/server'
import type {T1} from '@devvit/web/shared'
import type {GameResult, Repair} from '../shared/api.ts'
import {breaksOf, districtNames, districtOrder} from './calendar.ts'

export const REPAIR_GOAL = 25

const repairKey = (day: number): string => `day:${day}:repair`
const fixersKey = (day: number): string => `day:${day}:fixers`

export function brokenNames(day: number): string {
  return breaksOf(day)
    .map(({district}) => districtNames[district] ?? district)
    .join(' and ')
}

export async function repairOf(day: number): Promise<Repair> {
  const goal = REPAIR_GOAL * breaksOf(day).length
  const wins = Number((await redis.hGet(repairKey(day), 'wins')) ?? 0)
  return {wins, goal, percent: Math.min(100, Math.floor((wins * 100) / goal))}
}

export function fixedLine(day: number, fixers: number): string {
  const verb = breaksOf(day).length > 1 ? 'are' : 'is'
  return `${brokenNames(day)} ${verb} fixed. Thanks, ${fixers} of you.`
}

export async function addRepair(
  day: number,
  userId: string,
  results: GameResult[],
  prompt: () => Promise<T1>,
): Promise<number> {
  const fixes = breaksOf(day).filter(
    ({district}) => results[districtOrder.indexOf(district)]?.won,
  ).length
  if (fixes === 0) return 0
  const goal = REPAIR_GOAL * breaksOf(day).length
  const wins = await redis.hIncrBy(repairKey(day), 'wins', fixes)
  await redis.hSet(fixersKey(day), {[userId]: '1'})
  if (
    wins >= goal &&
    (await redis.hSetNX(repairKey(day), 'fixed', '1')) === 1
  ) {
    const fixers = Object.keys(await redis.hGetAll(fixersKey(day))).length
    await reddit.submitComment({
      id: await prompt(),
      text: fixedLine(day, fixers),
      runAs: 'APP',
    })
  }
  return Math.round((fixes * 100) / goal)
}
