import {context} from '@devvit/web/server'
export function utcDay(now: number = Date.now()): number {
  return Math.floor(now / 86_400_000)
}

export type Difficulty = {
  name: string
  steps: number[]
  percent: number
  breaks: number
}

const SPEEDS = [1, 1.25, 1.5, 1.75, 2]
const warmBoot: Difficulty = {
  name: 'Warm boot',
  steps: [2, 2, 3, 3, 3],
  percent: 100,
  breaks: 1,
}
const normal: Difficulty = {
  name: 'Normal',
  steps: [3, 3, 3, 4, 4],
  percent: 115,
  breaks: 1,
}
const hard: Difficulty = {
  name: 'Hard',
  steps: [3, 3, 4, 4, 5],
  percent: 130,
  breaks: 1,
}
const harder: Difficulty = {
  name: 'Harder',
  steps: [3, 4, 4, 5, 5],
  percent: 140,
  breaks: 2,
}
const brutal: Difficulty = {
  name: 'Brutal',
  steps: [3, 4, 4, 5, 5],
  percent: 150,
  breaks: 2,
}
export const glitchDay: Difficulty = {
  name: 'Glitch Day',
  steps: [3, 3, 4, 4, 5],
  percent: 130,
  breaks: 4,
}
export const districtDay: Difficulty = {...normal, name: 'District Day'}
const week = [brutal, warmBoot, normal, districtDay, hard, glitchDay, harder]

export function difficultyOf(day: number): Difficulty {
  return week[(day + 4) % 7] ?? normal
}

export function speedOf(step: number): number {
  return SPEEDS[step - 1] ?? 1
}

export type Twist = 'Mirror' | 'UpsideDown' | 'Blink'
export type Break = {district: string; twist: Twist}

export const districtOrder = [
  'SiliconStreet',
  'OsDiner',
  'NetworkDocks',
  'MemoryLane',
  'CodeLibrary',
]
export const districtNames: Record<string, string> = {
  SiliconStreet: 'Silicon Street',
  OsDiner: 'OS Diner',
  NetworkDocks: 'Network Docks',
  MemoryLane: 'Memory Lane',
  CodeLibrary: 'Code Library',
}

export const fairBreaks: Record<string, Twist[]> = {
  SiliconStreet: ['Mirror', 'UpsideDown', 'Blink'],
  OsDiner: ['Mirror', 'UpsideDown', 'Blink'],
  NetworkDocks: ['Mirror', 'UpsideDown', 'Blink'],
  MemoryLane: ['UpsideDown', 'Blink'],
}

function seeded(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

export function featuredOf(day: number): string | null {
  return difficultyOf(day) === districtDay
    ? (districtOrder[Math.floor(day / 7) % districtOrder.length] ?? null)
    : null
}

export function districtsOf(day: number): string[] {
  const featured = featuredOf(day)
  return featured ? districtOrder.map(() => featured) : districtOrder
}

export function breaksOf(day: number): Break[] {
  const random = seeded(day * 7919)
  const pick = <T>(items: T[]): T =>
    items[Math.floor(random() * items.length)] as T
  const featured = featuredOf(day)
  if (featured) {
    const twists = fairBreaks[featured]
    return twists ? [{district: featured, twist: pick(twists)}] : []
  }
  const open = Object.keys(fairBreaks)
  const chosen: string[] = []
  while (chosen.length < difficultyOf(day).breaks && open.length > 0) {
    chosen.push(...open.splice(Math.floor(random() * open.length), 1))
  }
  return chosen
    .sort((a, b) => districtOrder.indexOf(a) - districtOrder.indexOf(b))
    .map(district => ({district, twist: pick(fairBreaks[district] ?? [])}))
}

export const NO_REPEAT_FROM = 20_796

export function scheduleOf(
  day: number,
): {from: number; breaks: Break[][]} | null {
  if (day < NO_REPEAT_FROM) return null
  const from = NO_REPEAT_FROM - 1
  return {
    from,
    breaks: Array.from({length: day - from + 2}, (_, index) =>
      breaksOf(from + index),
    ),
  }
}

export function postDay(): number {
  const day = context.postData?.day
  return typeof day === 'number' ? day : utcDay()
}

export type PostStatus = 'live' | 'ended' | 'moved'

export function postStatus(): PostStatus {
  if (context.postData?.live === true) return 'moved'
  return postDay() < utcDay() ? 'ended' : 'live'
}
