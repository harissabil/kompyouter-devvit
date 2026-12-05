export const FIRST_DAY = 20793

export function utcDay(now: number = Date.now()): number {
  return Math.floor(now / 86_400_000)
}
