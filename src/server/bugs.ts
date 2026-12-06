import {context, redis} from '@devvit/web/server'
import type {
  Bonus,
  BugPlant,
  Bugs,
  FoundRsp,
  PlantRsp,
  VoteRsp,
} from '../shared/api.ts'

export const CANDIDATES = 3
const PROGRAMS = 10
const MAX_SLOT = 40
const PIECES = 3

type Planted = {userId: string; name: string; plant: BugPlant; day: number}

const plantsKey = 'bugs:plants'
const ranKey = 'bugs:ran'
const plantedKey = (day: number): string => `day:${day}:bug-planted`
const candidatesKey = (day: number): string => `day:${day}:bug-candidates`
const votesKey = (day: number): string => `day:${day}:bug-votes`
const votersKey = (day: number): string => `day:${day}:bug-voters`
const bonusKey = (day: number): string => `day:${day}:bonus`
const foundKey = (day: number): string => `day:${day}:bonus-found`
const bonusPlayersKey = (day: number): string => `day:${day}:bonus-players`

export function validPlant(plant: unknown): plant is BugPlant {
  if (typeof plant !== 'object' || plant === null) return false
  const {program, chip, piece} = plant as Record<string, unknown>
  const within = (value: unknown, below: number): boolean =>
    Number.isInteger(value) &&
    (value as number) >= 0 &&
    (value as number) < below
  return (
    within(program, PROGRAMS) && within(chip, MAX_SLOT) && within(piece, PIECES)
  )
}

async function plants(): Promise<Map<string, Planted>> {
  const all = await redis.hGetAll(plantsKey)
  return new Map(
    Object.entries(all).map(([id, text]) => [id, JSON.parse(text) as Planted]),
  )
}

async function candidateIds(day: number): Promise<string[]> {
  const stored = await redis.get(candidatesKey(day))
  if (stored !== undefined) return JSON.parse(stored) as string[]
  const ran = await redis.hGetAll(ranKey)
  const chosen = [...(await plants()).entries()]
    .filter(([id, planted]) => planted.day < day && !(id in ran))
    .sort(([a, x], [b, y]) => y.day - x.day || a.localeCompare(b))
    .slice(0, CANDIDATES)
    .map(([id]) => id)
  if (chosen.length === 0) return []
  await redis.set(candidatesKey(day), JSON.stringify(chosen), {nx: true})
  return JSON.parse((await redis.get(candidatesKey(day))) ?? '[]') as string[]
}

async function winnerOf(day: number): Promise<string | null> {
  const ids = JSON.parse(
    (await redis.get(candidatesKey(day))) ?? '[]',
  ) as string[]
  const votes = await redis.hGetAll(votesKey(day))
  let best: string | null = null
  for (const id of ids) {
    const count = Number(votes[id] ?? 0)
    if (count > 0 && (best === null || count > Number(votes[best] ?? 0)))
      best = id
  }
  return best
}

export async function bonusOf(day: number): Promise<Bonus | null> {
  let id = await redis.get(bonusKey(day))
  if (id === undefined) {
    const winner = await winnerOf(day - 1)
    if (winner === null) return null
    await redis.set(bonusKey(day), winner, {nx: true})
    id = (await redis.get(bonusKey(day))) ?? winner
    await redis.hSet(ranKey, {[id]: `${day}`})
  }
  const planted = (await plants()).get(id)
  if (!planted) return null
  const found = await redis.hGetAll(foundKey(day))
  const userId = context.userId
  return {
    name: planted.name,
    plant: planted.plant,
    found: Number(found.found ?? 0),
    played: Number(found.played ?? 0),
    done: userId
      ? (await redis.hGet(bonusPlayersKey(day), userId)) !== undefined
      : false,
  }
}

export async function bugsOf(day: number): Promise<Bugs> {
  const all = await plants()
  const votes = await redis.hGetAll(votesKey(day))
  const userId = context.userId
  return {
    candidates: (await candidateIds(day)).flatMap(id => {
      const planted = all.get(id)
      return planted
        ? [
            {
              id,
              name: planted.name,
              plant: planted.plant,
              votes: Number(votes[id] ?? 0),
            },
          ]
        : []
    }),
    voted: userId ? ((await redis.hGet(votersKey(day), userId)) ?? null) : null,
    planted: userId
      ? (await redis.hGet(plantedKey(day), userId)) !== undefined
      : false,
  }
}

export async function plantBug(day: number, plant: unknown): Promise<PlantRsp> {
  const userId = context.userId
  const name = context.username
  if (!userId || !name || !validPlant(plant)) return {planted: false}
  const id = `${day}:${userId}`
  if ((await redis.hSetNX(plantedKey(day), userId, id)) !== 1)
    return {planted: false}
  const planted: Planted = {userId, name, plant, day}
  await redis.hSet(plantsKey, {[id]: JSON.stringify(planted)})
  return {planted: true}
}

export async function voteBug(day: number, id: unknown): Promise<VoteRsp> {
  const userId = context.userId
  const ids = await candidateIds(day)
  if (userId && typeof id === 'string' && ids.includes(id)) {
    if ((await redis.hSetNX(votersKey(day), userId, id)) === 1)
      await redis.hIncrBy(votesKey(day), id, 1)
  }
  return {bugs: await bugsOf(day)}
}

export async function foundBug(day: number, won: unknown): Promise<FoundRsp> {
  const userId = context.userId
  if (
    userId &&
    typeof won === 'boolean' &&
    (await redis.get(bonusKey(day))) !== undefined &&
    (await redis.hSetNX(bonusPlayersKey(day), userId, won ? '1' : '0')) === 1
  ) {
    await redis.hIncrBy(foundKey(day), 'played', 1)
    if (won) await redis.hIncrBy(foundKey(day), 'found', 1)
  }
  return {bonus: await bonusOf(day)}
}

const testPlants: BugPlant[] = [
  {program: 4, chip: 2, piece: 1},
  {program: 1, chip: 2, piece: 0},
  {program: 3, chip: 4, piece: 2},
  {program: 5, chip: 4, piece: 1},
]

export async function seedTestBugs(day: number): Promise<string> {
  const userId = context.userId
  const name = context.username
  if (!userId || !name) return 'Log in to test a bonus bug.'
  const ids = testPlants.map((_, index) => `test:${index}`)
  await redis.hSet(
    plantsKey,
    Object.fromEntries(
      testPlants.map((plant, index) => [
        ids[index],
        JSON.stringify({userId, name, plant, day: day - 1}),
      ]),
    ),
  )
  const [bonusId = '', ...candidates] = ids
  await redis.set(bonusKey(day), bonusId)
  await redis.hSet(ranKey, {[bonusId]: `${day}`})
  await redis.set(candidatesKey(day), JSON.stringify(candidates))
  for (const key of [votesKey, votersKey, foundKey, bonusPlayersKey])
    await redis.del(key(day))
  return 'Test bonus bug set, with three test bugs up for a vote.'
}
