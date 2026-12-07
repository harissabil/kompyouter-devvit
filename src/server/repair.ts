import {reddit, redis} from '@devvit/web/server'
import type {T1} from '@devvit/web/shared'
import type {GameResult, Repair} from '../shared/api.ts'
import {type Break, breaksOf, districtNames, districtsOf} from './calendar.ts'

export const REPAIR_GOAL = 25

const repairKey = (day: number): string => `day:${day}:repair`
const testBreakKey = (day: number): string => `day:${day}:test-break`
const testBreaks: Break[][] = [
  [{district: 'OsDiner', twist: 'Mirror'}],
  [{district: 'OsDiner', twist: 'UpsideDown'}],
  [{district: 'SiliconStreet', twist: 'Blink'}],
]

export async function currentBreaks(day: number): Promise<Break[]> {
  const test = await redis.get(testBreakKey(day))
  return test === undefined
    ? breaksOf(day)
    : (testBreaks[Number(test)] ?? breaksOf(day))
}

export async function cycleTestBreak(day: number): Promise<string> {
  const next = Number((await redis.get(testBreakKey(day))) ?? -1) + 1
  if (next >= testBreaks.length) {
    await redis.del(testBreakKey(day))
    return "Test twist off: today's real break is back."
  }
  await redis.set(testBreakKey(day), `${next}`)
  const [chosen] = testBreaks[next] ?? []
  return `Test twist: ${districtNames[chosen?.district ?? ''] ?? ''} ${chosen?.twist ?? ''}.`
}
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
  const goal =
    REPAIR_GOAL * Math.max(1, brokenGames(day, await currentBreaks(day)).length)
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
  const breaks = await currentBreaks(day)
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

const testGameKey = 'test:game'
const testGames = [
  'PixelMix',
  'GateKeeper',
  'ClockTick',
  'Interrupt',
  'CoreJuggle',
  'Untangle',
  'PacketRush',
  'LostPacket',
  'NameLookup',
  'Sweep',
  'CacheCatch',
  'Defrag',
  'SameList',
  'FindTheBug',
  'LoopCount',
  'MissingPiece',
]

export async function testGame(): Promise<string | null> {
  const index = await redis.get(testGameKey)
  return index === undefined ? null : (testGames[Number(index)] ?? null)
}

export async function cycleTestGame(): Promise<string> {
  const next = Number((await redis.get(testGameKey)) ?? -1) + 1
  if (next >= testGames.length) {
    await redis.del(testGameKey)
    return 'Test game off.'
  }
  await redis.set(testGameKey, `${next}`)
  return `Test game: ${testGames[next]}.`
}
