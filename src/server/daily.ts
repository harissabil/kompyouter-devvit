import {context, redis} from '@devvit/web/server'
import type {
  Board,
  BoardRow,
  GameResult,
  RunReq,
  RunRsp,
  Today,
} from '../shared/api.ts'
import {FIRST_DAY, utcDay} from './calendar.ts'
import {dailyPostId, postDay} from './posts.ts'

export const GAMES = 5
export const MAX_SCORE = 2500
const BASE_MILLIS = 8000
const SPEEDS = [1, 1, 1.25, 1.25, 1.5]
const WIN_POINTS = 100
const TIME_POINTS = 400
const BOARD_ROWS = 8

export function gameMillis(index: number): number {
  return Math.round(BASE_MILLIS / (SPEEDS[index] ?? 1))
}

export function gamePoints(results: GameResult[]): number[] {
  return results.slice(0, GAMES).map((result, index) => {
    if (!result.won) return 0
    const duration = gameMillis(index)
    const left = Math.min(Math.max(result.millisLeft, 0), duration)
    return WIN_POINTS + Math.round((TIME_POINTS * left) / duration)
  })
}

export function scoreRun(results: GameResult[]): number {
  return Math.min(
    gamePoints(results).reduce((sum, points) => sum + points, 0),
    MAX_SCORE,
  )
}

const scoresKey = (day: number): string => `day:${day}:scores`
const winsKey = (day: number): string => `day:${day}:wins`
const userKey = (userId: string): string => `user:${userId}`
const streaksKey = 'streaks'
const namesKey = 'names'

type User = {
  lastDay: number
  streak: number
  best: number
  score: number
  points: number[]
}

async function readUser(userId: string): Promise<User | null> {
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

function liveStreak(user: User | null, day: number): number {
  return user && user.lastDay >= day - 1 ? user.streak : 0
}

async function rankOf(key: string, member: string): Promise<number | null> {
  const players = await redis.zCard(key)
  const ascending = await redis.zRank(key, member)
  return ascending === undefined || ascending === null
    ? null
    : players - ascending
}

async function wins(day: number): Promise<number[]> {
  const counts = await redis.hGetAll(winsKey(day))
  return Array.from({length: GAMES}, (_, index) =>
    Number(counts[`${index}`] ?? 0),
  )
}

async function nameOf(userId: string): Promise<string> {
  return (await redis.hGet(namesKey, userId)) ?? 'someone'
}

async function topOf(
  day: number,
): Promise<{name: string; score: number} | null> {
  const [top] = await redis.zRange(scoresKey(day), 0, 0, {
    by: 'rank',
    reverse: true,
  })
  return top ? {name: await nameOf(top.member), score: top.score} : null
}

export async function today(): Promise<Today> {
  const current = utcDay()
  const day = Math.min(postDay(), current)
  const ended = day < current
  const userId = context.userId
  const players = await redis.zCard(scoresKey(day))
  const user = userId ? await readUser(userId) : null
  const played = user?.lastDay === day
  return {
    day,
    ended,
    todayPost: ended ? ((await dailyPostId(current)) ?? null) : null,
    top: await topOf(day),
    number: day - FIRST_DAY + 1,
    players,
    yesterday: await topOf(day - 1),
    wins: await wins(day),
    you: {
      fresh: user === null,
      played,
      streak: liveStreak(user, day),
      best: user?.best ?? 0,
      score: played ? (user?.score ?? 0) : null,
      points: played ? (user?.points ?? null) : null,
      rank: played && userId ? await rankOf(scoresKey(day), userId) : null,
    },
  }
}

export async function submitRun(req: RunReq): Promise<RunRsp> {
  const day = utcDay()
  const userId = context.userId
  const points = gamePoints(req.results)
  const score = scoreRun(req.results)
  const valid =
    userId !== undefined && req.day === day && req.results.length === GAMES
  const first =
    valid && (await redis.hSetNX(`day:${day}:runs`, userId, '1')) === 1
  if (first) {
    const user = await readUser(userId)
    const streak = user?.lastDay === day - 1 ? user.streak + 1 : 1
    await redis.hSet(userKey(userId), {
      lastDay: `${day}`,
      streak: `${streak}`,
      best: `${Math.max(user?.best ?? 0, score)}`,
      lastScore: `${score}`,
      lastPoints: points.join(','),
    })
    await redis.hSet(namesKey, {[userId]: context.username ?? 'someone'})
    await redis.zAdd(scoresKey(day), {member: userId, score})
    await redis.zAdd(streaksKey, {member: userId, score: streak})
    for (const [index, result] of req.results.entries()) {
      if (result.won) await redis.hIncrBy(winsKey(day), `${index}`, 1)
    }
  }
  console.log(
    `[run] instance=${req.instance} user=${userId} day=${req.day} counted=${first} score=${score}`,
  )
  const user = userId ? await readUser(userId) : null
  return {
    counted: first,
    score,
    points,
    rank: userId ? await rankOf(scoresKey(day), userId) : null,
    players: await redis.zCard(scoresKey(day)),
    streak: liveStreak(user, day),
    best: user?.best ?? 0,
    wins: await wins(day),
  }
}

export async function board(): Promise<Board> {
  const day = utcDay()
  const userId = context.userId
  const todayTop = await redis.zRange(scoresKey(day), 0, BOARD_ROWS - 1, {
    by: 'rank',
    reverse: true,
  })
  const todayRows: BoardRow[] = await Promise.all(
    todayTop.map(async (entry, index) => ({
      rank: index + 1,
      name: await nameOf(entry.member),
      value: entry.score,
      you: entry.member === userId,
    })),
  )
  const streakTop = await redis.zRange(streaksKey, 0, BOARD_ROWS * 3 - 1, {
    by: 'rank',
    reverse: true,
  })
  const live = await Promise.all(
    streakTop.map(async entry => ({
      entry,
      streak: liveStreak(await readUser(entry.member), day),
    })),
  )
  const streakRows: BoardRow[] = await Promise.all(
    live
      .filter(row => row.streak > 0)
      .slice(0, BOARD_ROWS)
      .map(async (row, index) => ({
        rank: index + 1,
        name: await nameOf(row.entry.member),
        value: row.streak,
        you: row.entry.member === userId,
      })),
  )
  const user = userId ? await readUser(userId) : null
  const todayRank = userId ? await rankOf(scoresKey(day), userId) : null
  const streakRank = userId ? await rankOf(streaksKey, userId) : null
  return {
    today: todayRows,
    streaks: streakRows,
    youToday:
      userId && todayRank && user
        ? {rank: todayRank, name: 'You', value: user.score, you: true}
        : null,
    youStreak:
      userId && streakRank && liveStreak(user, day) > 0
        ? {
            rank: streakRank,
            name: 'You',
            value: liveStreak(user, day),
            you: true,
          }
        : null,
  }
}

export async function resetRun(): Promise<void> {
  const day = utcDay()
  const userId = context.userId
  if (!userId) return
  const user = await readUser(userId)
  if (user?.lastDay === day) {
    for (const [index, points] of user.points.entries()) {
      if (points > 0) await redis.hIncrBy(winsKey(day), `${index}`, -1)
    }
  }
  await redis.hDel(`day:${day}:runs`, [userId])
  await redis.zRem(scoresKey(day), [userId])
  await redis.del(userKey(userId))
  await redis.zRem(streaksKey, [userId])
}
