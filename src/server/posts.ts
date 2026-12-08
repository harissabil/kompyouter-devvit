import {context, reddit, redis} from '@devvit/web/server'
import type {T3} from '@devvit/web/shared'
import {bootNumber, markFirstDay} from './boots.ts'
import {
  breaksOf,
  difficultyOf,
  districtNames,
  featuredOf,
  glitchDay,
  utcDay,
} from './calendar.ts'
import {pinPrompt} from './comments.ts'
import {brokenNames} from './repair.ts'

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const months = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

const postKey = (day: number): string => `day:${day}:post`
const livePostKey = 'live:post'
const UNPIN_DAYS = 7

export function postTitle(day: number, number: number): string {
  const date = new Date(day * 86_400_000)
  const stamp = `${weekdays[date.getUTCDay()]}, ${months[date.getUTCMonth()]} ${date.getUTCDate()}`
  if (difficultyOf(day) === glitchDay)
    return `Daily Boot #${number} · ${glitchDay.name}`
  const featured = featuredOf(day)
  const theme = featured
    ? `District Day: ${districtNames[featured]}`
    : `Glitch broke ${brokenNames(breaksOf(day))}`
  return `Daily Boot #${number} · ${stamp} · ${theme}`
}

export async function dailyPostId(day: number): Promise<T3 | undefined> {
  return (await redis.get(postKey(day))) as T3 | undefined
}

export async function postToday(): Promise<{
  id: T3
  url: string
  created: boolean
}> {
  const day = utcDay()
  await markFirstDay(day)
  const existing = await dailyPostId(day)
  if (existing) {
    await pinToday()
    const post = await reddit.getPostById(existing)
    return {id: post.id, url: post.url, created: false}
  }
  const post = await reddit.submitCustomPost({
    subredditName: context.subredditName,
    title: postTitle(day, await bootNumber(day)),
    postData: {day},
  })
  await redis.set(postKey(day), post.id)
  await pinPrompt(day, post.id)
  await pinToday()
  return {id: post.id, url: post.url, created: true}
}

export async function pinToday(): Promise<void> {
  const today = utcDay()
  const older = [(await redis.get(livePostKey)) as T3 | undefined]
  for (let day = today - UNPIN_DAYS; day < today; day++)
    older.push(await dailyPostId(day))
  for (const id of older) {
    if (!id) continue
    const post = await reddit.getPostById(id)
    if (post.stickied) await post.unsticky()
  }
  const current = await dailyPostId(today)
  if (!current) return
  const post = await reddit.getPostById(current)
  if (!post.stickied) await post.sticky(1)
}
