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
import {INTRO, introOn, livePostKey, pinPrompt} from './comments.ts'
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
const LIVE_TITLE = "Kompyouter Daily Boot: today's boot, every day"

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

export function postDay(): number {
  const day = context.postData?.day
  return typeof day === 'number' ? day : utcDay()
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
  console.log(`[post] day=${day} id=${post.id} at=${new Date().toISOString()}`)
  return {id: post.id, url: post.url, created: true}
}

export async function postLive(): Promise<{url: string; created: boolean}> {
  const existing = (await redis.get(livePostKey)) as T3 | undefined
  if (existing) {
    await introOn(existing)
    return {url: (await reddit.getPostById(existing)).url, created: false}
  }
  const post = await reddit.submitCustomPost({
    subredditName: context.subredditName,
    title: LIVE_TITLE,
    postData: {live: true},
  })
  await redis.set(livePostKey, post.id)
  await post.sticky(2)
  await introOn(post.id)
  return {url: post.url, created: true}
}

export async function tidyLive(): Promise<string[]> {
  const live = (await redis.get(livePostKey)) as T3 | undefined
  if (!live) return []
  const author = (await reddit.getPostById(live)).authorId
  const duplicates = (
    await reddit
      .getNewPosts({subredditName: context.subredditName, limit: 100})
      .all()
  ).filter(
    post =>
      post.id !== live &&
      post.title === LIVE_TITLE &&
      post.authorId === author &&
      !post.removed,
  )
  for (const post of duplicates) await post.remove()
  const intro = await introOn(live)
  const staleIntros = (
    await reddit.getComments({postId: live, limit: 100}).all()
  ).filter(
    comment =>
      comment.id !== intro &&
      comment.body === INTRO &&
      comment.authorId === author &&
      !comment.removed,
  )
  for (const comment of staleIntros) await comment.remove()
  return [...duplicates.map(post => post.id), ...staleIntros.map(c => c.id)]
}

const UNPIN_DAYS = 7

export async function unpinDaily(): Promise<T3[]> {
  const today = utcDay()
  const unpinned: T3[] = []
  for (let day = today - UNPIN_DAYS; day <= today; day++) {
    const id = await dailyPostId(day)
    if (!id) continue
    const post = await reddit.getPostById(id)
    if (!post.stickied) continue
    await post.unsticky()
    unpinned.push(id)
  }
  return unpinned
}
