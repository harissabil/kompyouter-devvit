export type ErrorRsp = {error: string; status: number}

export type GameResult = {won: boolean; millisLeft: number}

export type Repair = {wins: number; goal: number; percent: number}

export type Today = {
  day: number
  difficulty: string
  featured: string | null
  breaks: {district: string; twist: string}[]
  schedule: {from: number; breaks: {district: string; twist: string}[][]} | null
  repair: Repair
  postState: 'live' | 'ended' | 'moved'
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
    cards: OwnedCard[]
    met: string[]
    muted: boolean
  }
}

export type RunReq = {
  day: number
  results: GameResult[]
  card?: number
  games?: unknown
}

export type RunRsp = {
  counted: boolean
  cards: OwnedCard[]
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
  Comment: 'api/comment',
  Plant: 'api/bug/plant',
  Vote: 'api/bug/vote',
  Found: 'api/bug/found',
  Mute: 'api/mute',
  OnAppInstall: 'internal/on/app/install',
  OnAppUpgrade: 'internal/on/app/upgrade',
  OnMenuNewPost: 'internal/on/menu/new-post',
  DailyPostTask: 'internal/scheduler/daily-post',
} as const

export const EndpointMethod = {
  [Endpoint.Today]: 'GET',
  [Endpoint.Run]: 'POST',
  [Endpoint.Board]: 'GET',
  [Endpoint.Comment]: 'POST',
  [Endpoint.Plant]: 'POST',
  [Endpoint.Vote]: 'POST',
  [Endpoint.Found]: 'POST',
  [Endpoint.Mute]: 'POST',
  [Endpoint.OnAppInstall]: 'POST',
  [Endpoint.OnAppUpgrade]: 'POST',
  [Endpoint.OnMenuNewPost]: 'POST',
  [Endpoint.DailyPostTask]: 'POST',
} as const satisfies {[endpoint: string]: 'GET' | 'POST'}

export type CommentRsp = {posted: boolean}

export type OwnedCard = {number: number; boot: number | null}
