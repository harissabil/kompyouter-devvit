import {redis} from '@devvit/web/server'

export const scoresKey = (day: number): string => `day:${day}:scores`
export const namesKey = 'names'

export async function rankOf(
  key: string,
  member: string,
): Promise<number | null> {
  const players = await redis.zCard(key)
  const ascending = await redis.zRank(key, member)
  return ascending === undefined || ascending === null
    ? null
    : players - ascending
}

export async function nameOf(userId: string): Promise<string> {
  return (await redis.hGet(namesKey, userId)) ?? 'someone'
}

export async function topOf(
  day: number,
): Promise<{name: string; score: number} | null> {
  const [top] = await redis.zRange(scoresKey(day), 0, 0, {
    by: 'rank',
    reverse: true,
  })
  return top ? {name: await nameOf(top.member), score: top.score} : null
}
