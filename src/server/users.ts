import {context, redis} from '@devvit/web/server'
import type {OwnedCard} from '../shared/api.ts'
import {bootNumber} from './boots.ts'

export const userKey = (userId: string): string => `user:${userId}`

export type User = {
  lastDay: number
  streak: number
  best: number
  score: number
  points: number[]
}

export async function readUser(userId: string): Promise<User | null> {
  const user = await redis.hGetAll(userKey(userId))
  if (!user.lastDay) return null
  return {
    lastDay: Number(user.lastDay),
    streak: Number(user.streak ?? 0),
    best: Number(user.best ?? 0),
    score: Number(user.lastScore ?? 0),
    points: (user.lastPoints ?? '').split(',').filter(Boolean).map(Number),
  }
}

export function liveStreak(user: User | null, day: number): number {
  return user && user.lastDay >= day - 1 ? user.streak : 0
}

export const CARD_COUNT = 30
const cardsKey = (userId: string): string => `user:${userId}:cards`

const FIRST_POSSIBLE_DAY = 20_000

export async function cardsOf(userId: string): Promise<OwnedCard[]> {
  const owned = Object.entries(await redis.hGetAll(cardsKey(userId)))
  const cards = await Promise.all(
    owned.map(async ([card, day]) => ({
      number: Number(card),
      boot:
        Number(day) >= FIRST_POSSIBLE_DAY
          ? await bootNumber(Number(day))
          : null,
    })),
  )
  return cards.sort((a, b) => a.number - b.number)
}

export async function collect(
  userId: string,
  card: number,
  day: number,
): Promise<boolean> {
  if (!Number.isInteger(card) || card < 1 || card > CARD_COUNT) return false
  return (await redis.hSetNX(cardsKey(userId), `${card}`, `${day}`)) === 1
}

const mutedKey = (userId: string): string => `user:${userId}:muted`

export async function mutedOf(userId: string): Promise<boolean> {
  return (await redis.get(mutedKey(userId))) === '1'
}

export async function mute(muted: unknown): Promise<{muted: boolean}> {
  const userId = context.userId
  if (!userId || typeof muted !== 'boolean') return {muted: false}
  if (muted) await redis.set(mutedKey(userId), '1')
  else await redis.del(mutedKey(userId))
  return {muted}
}

const metKey = (userId: string): string => `user:${userId}:met`
const GAME_NAME = /^[A-Za-z]{1,24}$/

export async function metOf(userId: string): Promise<string[]> {
  return Object.keys(await redis.hGetAll(metKey(userId)))
}

export async function meet(userId: string, games: unknown): Promise<void> {
  if (!Array.isArray(games)) return
  const names = games
    .slice(0, 5)
    .filter(
      (game): game is string =>
        typeof game === 'string' && GAME_NAME.test(game),
    )
  if (names.length > 0)
    await redis.hSet(
      metKey(userId),
      Object.fromEntries(names.map(name => [name, '1'])),
    )
}
