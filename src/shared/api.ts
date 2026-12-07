export type ErrorRsp = {error: string; status: number}

export type GameResult = {won: boolean; millisLeft: number}

export type Repair = {wins: number; goal: number; percent: number}

export type Today = {
  day: number
  testGame: string | null
  difficulty: string
  featured: string | null
  breaks: {district: string; twist: string}[]
  repair: Repair
  ended: boolean
  todayPost: string | null
  top: {name: string; score: number} | null
  number: number
  players: number
  yesterday: {name: string; score: number} | null
  wins: number[]
  bonus: Bonus | null
  bugs: Bugs
  you: {
    guest: boolean
    fresh: boolean
    played: boolean
    streak: number
    best: number
    score: number | null
    points: number[] | null
    rank: number | null
    commented: boolean
    cards: number[]
    met: string[]
  }
}

export type RunReq = {
  day: number
  results: GameResult[]
  instance?: string
  card?: number
  games?: unknown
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

export type BugPlant = {program: number; chip: number; piece: number}

export type Bonus = {
  name: string
  plant: BugPlant
  found: number
  played: number
  done: boolean
}

export type Candidate = {
  id: string
  name: string
  plant: BugPlant
  votes: number
}

export type Bugs = {
  candidates: Candidate[]
  voted: string | null
  planted: boolean
}

export type PlantRsp = {planted: boolean}
export type VoteRsp = {bugs: Bugs}
export type FoundRsp = {bonus: Bonus | null}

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
  Plant: 'api/bug/plant',
  Vote: 'api/bug/vote',
  Found: 'api/bug/found',
  OnAppInstall: 'internal/on/app/install',
  OnAppUpgrade: 'internal/on/app/upgrade',
  OnMenuNewPost: 'internal/on/menu/new-post',
  OnMenuResetRun: 'internal/on/menu/reset-run',
  OnMenuTestTwist: 'internal/on/menu/test-twist',
  OnMenuTestGame: 'internal/on/menu/test-game',
  OnMenuTestBonus: 'internal/on/menu/test-bonus',
  OnMenuLivePost: 'internal/on/menu/live-post',
  DailyPostTask: 'internal/scheduler/daily-post',
} as const

export const EndpointMethod = {
  [Endpoint.Today]: 'GET',
  [Endpoint.Run]: 'POST',
  [Endpoint.Board]: 'GET',
  [Endpoint.Log]: 'POST',
  [Endpoint.Comment]: 'POST',
  [Endpoint.Plant]: 'POST',
  [Endpoint.Vote]: 'POST',
  [Endpoint.Found]: 'POST',
  [Endpoint.OnAppInstall]: 'POST',
  [Endpoint.OnAppUpgrade]: 'POST',
  [Endpoint.OnMenuNewPost]: 'POST',
  [Endpoint.OnMenuResetRun]: 'POST',
  [Endpoint.OnMenuTestTwist]: 'POST',
  [Endpoint.OnMenuTestGame]: 'POST',
  [Endpoint.OnMenuTestBonus]: 'POST',
  [Endpoint.OnMenuLivePost]: 'POST',
  [Endpoint.DailyPostTask]: 'POST',
} as const satisfies {[endpoint: string]: 'GET' | 'POST'}

export type CommentRsp = {posted: boolean}
