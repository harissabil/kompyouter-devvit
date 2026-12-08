import {reddit, redis} from '@devvit/web/server'
import type {T1} from '@devvit/web/shared'
import type {GameResult, Repair} from '../shared/api.ts'
import {type Break, breaksOf, districtNames, districtsOf} from './calendar.ts'

export const REPAIR_GOAL = 25

const repairKey = (day: number): string => `day:${day}:repair`
const fixersKey = (day: number): string => `day:${day}:fixers`

export function brokenNames(breaks: Break[]): string {
  const names = breaks.map(({district}) => districtNames[district] ?? district)
  const last = names.pop()
  return names.length > 0 ? `${names.join(', ')} and ${last}` : (last ?? '')
}

function brokenGames(day: number, breaks: Break[]): number[] {
  const broken = new Set(breaks.map(item => item.district))
  return districtsOf(day).flatMap((district, index) =>
    broken.has(district) ? [index] : [],
  )
}

export async function repairOf(day: number): Promise<Repair> {
  const goal = REPAIR_GOAL * Math.max(1, brokenGames(day, breaksOf(day)).length)
  const wins = Number((await redis.hGet(repairKey(day), 'wins')) ?? 0)
  return {wins, goal, percent: Math.min(100, Math.floor((wins * 100) / goal))}
}

export function fixedLine(breaks: Break[], fixers: number): string {
  const verb = breaks.length > 1 ? 'are' : 'is'
  return `${brokenNames(breaks)} ${verb} fixed. Thanks, ${fixers} of you.`
}

export async function addRepair(
  day: number,
  userId: string,
  results: GameResult[],
  prompt: () => Promise<T1>,
): Promise<number> {
  const breaks = breaksOf(day)
  const games = brokenGames(day, breaks)
  const fixes = games.filter(index => results[index]?.won).length
  if (fixes === 0) return 0
  const goal = REPAIR_GOAL * games.length
  const wins = await redis.hIncrBy(repairKey(day), 'wins', fixes)
  await redis.hSet(fixersKey(day), {[userId]: '1'})
  if (
    wins >= goal &&
    (await redis.hSetNX(repairKey(day), 'fixed', '1')) === 1
  ) {
    const fixers = Object.keys(await redis.hGetAll(fixersKey(day))).length
    await reddit.submitComment({
      id: await prompt(),
      text: fixedLine(breaks, fixers),
      runAs: 'APP',
    })
  }
  return Math.round((fixes * 100) / goal)
}
