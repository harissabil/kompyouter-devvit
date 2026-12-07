import {context, redis} from '@devvit/web/server'
import type {
  Board,
  BoardRow,
  GameResult,
  RunReq,
  RunRsp,
  Today,
} from '../shared/api.ts'
import {bootNumber} from './boots.ts'
import {bonusOf, bugsOf} from './bugs.ts'
import {difficultyOf, featuredOf, speedOf, utcDay} from './calendar.ts'
import {hasCommented, promptFor} from './comments.ts'
import {dailyPostId, postDay} from './posts.ts'
import {addRepair, currentBreaks, repairOf, testGame} from './repair.ts'
import {
  cardsOf,
  collect,
  liveStreak,
  meet,
  metOf,
  readUser,
  userKey,
} from './users.ts'

export const GAMES = 5
const PERFECT_POINTS = 2500
const BASE_MILLIS = 8000
const WIN_POINTS = 100
const TIME_POINTS = 400
const BOARD_ROWS = 8

export function gameMillis(day: number, index: number): number {
  return Math.round(BASE_MILLIS / speedOf(difficultyOf(day).steps[index] ?? 1))
}

export function maxScore(day: number): number {
  return (PERFECT_POINTS * difficultyOf(day).percent) / 100
}

export function gamePoints(day: number, results: GameResult[]): number[] {
  const percent = difficultyOf(day).percent
  return results.slice(0, GAMES).map((result, index) => {
    if (!result.won) return 0
    const duration = gameMillis(day, index)
    const left = Math.min(Math.max(result.millisLeft, 0), duration)
    const points = WIN_POINTS + Math.round((TIME_POINTS * left) / duration)
    return Math.floor((points * percent + 50) / 100)
  })
}

export function scoreRun(day: number, results: GameResult[]): number {
  return Math.min(
    gamePoints(day, results).reduce((sum, points) => sum + points, 0),
    maxScore(day),
  )
}

const scoresKey = (day: number): string => `day:${day}:scores`
const winsKey = (day: number): string => `day:${day}:wins`
const streaksKey = 'streaks'
const namesKey = 'names'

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
    testGame: await testGame(),
    difficulty: difficultyOf(day).name,
    featured: featuredOf(day),
    breaks: await currentBreaks(day),
    repair: await repairOf(day),
    ended,
    todayPost: ended ? ((await dailyPostId(current)) ?? null) : null,
    top: await topOf(day),
    number: await bootNumber(day),
    players,
    yesterday: await topOf(day - 1),
    wins: await wins(day),
    bonus: ended ? null : await bonusOf(day),
    bugs: await bugsOf(day),
    you: {
      guest: userId === undefined,
      fresh: user === null,
      played,
      streak: liveStreak(user, day),
      best: user?.best ?? 0,
      score: played ? (user?.score ?? 0) : null,
      points: played ? (user?.points ?? null) : null,
      rank: played && userId ? await rankOf(scoresKey(day), userId) : null,
      commented: userId ? await hasCommented(day, userId) : false,
      cards: userId ? await cardsOf(userId) : [],
      met: userId ? await metOf(userId) : [],
    },
  }
}

export async function submitRun(req: RunReq): Promise<RunRsp> {
  const day = utcDay()
  const userId = context.userId
  const points = gamePoints(day, req.results)
  const score = scoreRun(day, req.results)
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
  if (userId) await meet(userId, req.games)
  const newCard =
    first && req.card !== undefined ? await collect(userId, req.card) : false
  const postId = context.postId
  const added =
    first && postId
      ? await addRepair(day, userId, req.results, () => promptFor(day, postId))
      : 0
  console.log(
    `[run] instance=${req.instance} user=${userId} day=${req.day} counted=${first} score=${score}`,
  )
  const user = userId ? await readUser(userId) : null
  return {
    counted: first,
    cards: userId ? await cardsOf(userId) : [],
    newCard,
    repair: await repairOf(day),
    added,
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
