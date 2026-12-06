export type ErrorRsp = {error: string; status: number}

export type GameResult = {won: boolean; millisLeft: number}

export type Repair = {wins: number; goal: number; percent: number}

export type Today = {
  day: number
  testGame: string | null
  difficulty: string
  breaks: {district: string; twist: string}[]
  repair: Repair
  ended: boolean
  todayPost: string | null
  top: {name: string; score: number} | null
  number: number
  players: number
  yesterday: {name: string; score: number} | null
  wins: number[]
  you: {
    fresh: boolean
    played: boolean
    streak: number
    best: number
    score: number | null
    points: number[] | null
    rank: number | null
    commented: boolean
    cards: number[]
  }
}

export type RunReq = {
  day: number
  results: GameResult[]
  instance?: string
  card?: number
}

export type RunRsp = {
  counted: boolean
  cards: number[]
  newCard: boolean
  repair: Repair
  added: number
  score: number
  points: number[]
  rank: number | null
  players: number
  streak: number
  best: number
  wins: number[]
}

export type BoardRow = {rank: number; name: string; value: number; you: boolean}

export type Board = {
  today: BoardRow[]
  streaks: BoardRow[]
  youToday: BoardRow | null
  youStreak: BoardRow | null
}

export type Endpoint = (typeof Endpoint)[keyof typeof Endpoint]
export const Endpoint = {
  Today: 'api/today',
  Run: 'api/run',
  Board: 'api/board',
  Log: 'api/log',
  Comment: 'api/comment',
  OnAppInstall: 'internal/on/app/install',
  OnMenuNewPost: 'internal/on/menu/new-post',
  OnMenuResetRun: 'internal/on/menu/reset-run',
  OnMenuTestTwist: 'internal/on/menu/test-twist',
  OnMenuTestGame: 'internal/on/menu/test-game',
  DailyPostTask: 'internal/scheduler/daily-post',
} as const

export const EndpointMethod = {
  [Endpoint.Today]: 'GET',
  [Endpoint.Run]: 'POST',
  [Endpoint.Board]: 'GET',
  [Endpoint.Log]: 'POST',
  [Endpoint.Comment]: 'POST',
  [Endpoint.OnAppInstall]: 'POST',
  [Endpoint.OnMenuNewPost]: 'POST',
  [Endpoint.OnMenuResetRun]: 'POST',
  [Endpoint.OnMenuTestTwist]: 'POST',
  [Endpoint.OnMenuTestGame]: 'POST',
  [Endpoint.DailyPostTask]: 'POST',
} as const satisfies {[endpoint: string]: 'GET' | 'POST'}

export type CommentRsp = {posted: boolean}
