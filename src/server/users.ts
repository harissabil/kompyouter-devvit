import {redis} from '@devvit/web/server'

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
