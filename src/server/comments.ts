import {context, reddit, redis} from '@devvit/web/server'
import type {T1, T3} from '@devvit/web/shared'
import type {CommentRsp} from '../shared/api.ts'
import {bootNumber} from './boots.ts'
import {utcDay} from './calendar.ts'
import {liveStreak, readUser} from './users.ts'

const PROMPT = 'Post your Daily Boot score here.'
const promptKey = (day: number, postId: T3): string =>
  `day:${day}:prompt:${postId}`
const commentsKey = (day: number): string => `day:${day}:comments`

export async function hasCommented(
  day: number,
  userId: string,
): Promise<boolean> {
  return (await redis.hGet(commentsKey(day), userId)) !== undefined
}

export async function pinPrompt(day: number, postId: T3): Promise<T1> {
  const existing = await redis.get(promptKey(day, postId))
  if (existing) return existing as T1
  const prompt = await reddit.submitComment({
    id: postId,
    text: PROMPT,
    runAs: 'APP',
  })
  await prompt.distinguish(true)
  await redis.set(promptKey(day, postId), prompt.id)
  return prompt.id
}

export function scoreLine(
  boot: number,
  points: number[],
  score: number,
  streak: number,
): string {
  const marks = points.map(won => (won > 0 ? '✓' : '✗')).join('')
  const streakPart = streak > 0 ? ` · streak ${streak}` : ''
  return `Daily Boot #${boot} · ${score.toLocaleString('en-US')} · ${marks}${streakPart}`
}

export async function commentScore(): Promise<CommentRsp> {
  const day = utcDay()
  const userId = context.userId
  const postId = context.postId
  if (!userId || !postId) return {posted: false}
  const user = await readUser(userId)
  if (user?.lastDay !== day) return {posted: false}
  if ((await redis.hSetNX(commentsKey(day), userId, '1')) !== 1)
    return {posted: false}
  const prompt = await pinPrompt(day, postId)
  await reddit.submitComment({
    id: prompt,
    text: scoreLine(
      await bootNumber(day),
      user.points,
      user.score,
      liveStreak(user, day),
    ),
    runAs: 'USER',
  })
  return {posted: true}
}
