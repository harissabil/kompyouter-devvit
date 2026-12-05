export const FIRST_DAY = 20793

export function utcDay(now: number = Date.now()): number {
  return Math.floor(now / 86_400_000)
}

export type Difficulty = {name: string; steps: number[]; percent: number}

const SPEEDS = [1, 1.25, 1.5, 1.75, 2]
const warmBoot: Difficulty = {
  name: 'Warm boot',
  steps: [2, 2, 3, 3, 3],
  percent: 100,
}
const normal: Difficulty = {
  name: 'Normal',
  steps: [3, 3, 3, 4, 4],
  percent: 115,
}
const hard: Difficulty = {name: 'Hard', steps: [3, 3, 4, 4, 5], percent: 130}
const harder: Difficulty = {
  name: 'Harder',
  steps: [3, 4, 4, 5, 5],
  percent: 140,
}
const brutal: Difficulty = {
  name: 'Brutal',
  steps: [3, 4, 4, 5, 5],
  percent: 150,
}
const week = [brutal, warmBoot, normal, normal, hard, hard, harder]

export function difficultyOf(day: number): Difficulty {
  return week[(day + 4) % 7] ?? normal
}

export function speedOf(step: number): number {
  return SPEEDS[step - 1] ?? 1
}
