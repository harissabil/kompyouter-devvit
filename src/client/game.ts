import {navigateToPost} from '@devvit/web/client'
import type {T3} from '@devvit/web/shared'
import type {
  Board,
  BoardRow,
  CommentRsp,
  Repair,
  RunReq,
  RunRsp,
  Today,
} from '../shared/api.ts'
import {
  byId,
  dayName,
  districtColors,
  element,
  fitStage,
  getJson,
  loadToday,
  number,
  untilNextBoot,
} from './common.ts'
import {bonusFinished, bonusLabel, setCommunity, showBugs} from './community.ts'

type Kompyouter = {
  kompyouterGameReady: (games: string, cards: string, bugs: string) => void
  kompyouterRunFinished: (request: string) => void
  kompyouterBonusFinished: (won: boolean) => void
  kompyouterStart?: () => void
  kompyouterBonus?: () => void
  kompyouterMute?: (muted: boolean) => void
  kompyouterMenu?: (menu: boolean) => void
  kompyouterOpen?: string
}

const page = window as unknown as Window & Kompyouter
const placeColors = ['#FFD23F', '#D9D9E3', '#E8A15A']
let games: string[] = []
let board: Board | null = null
type Card = {
  number: number
  title: string
  explanation: string
  inRealLife: string
  district: string
}
let cards: {today: Card; all: Card[]} | null = null
let owned: number[] = []

for (const stage of document.querySelectorAll<HTMLElement>('.stage'))
  fitStage(stage, 440, 880)

const todayLoad = loadToday()

const muteButton = byId('mute')
void todayLoad.then(today => {
  const show = (muted: boolean): void =>
    muteButton.setAttribute('aria-pressed', `${muted}`)
  show(today.you.muted)
  muteButton.addEventListener('click', () => {
    const muted = muteButton.getAttribute('aria-pressed') !== 'true'
    show(muted)
    page.kompyouterMute?.(muted)
    if (!today.you.guest) void getJson('/api/mute', {muted})
  })
})

type GameFile = {path: string; size: number; plain: number}
type Loading = {kompyouterLoaded: number; kompyouterGzip: boolean}

async function showProgress(): Promise<void> {
  const files: GameFile[] = await (await fetch('files.json')).json()
  const wasm = files.filter(file => file.path.endsWith('.gz'))
  const packed = wasm.reduce((sum, file) => sum + file.size, 0)
  const plain = wasm.reduce((sum, file) => sum + file.plain, 0)
  const bar = byId('progress')
  const step = (): void => {
    const loading = window as unknown as Loading
    const loaded = loading.kompyouterLoaded
    const total = loading.kompyouterGzip ? packed : plain
    bar.style.width = `${Math.max(4, Math.min(100, (loaded * 100) / total))}%`
    if (!byId('loading').classList.contains('hidden'))
      requestAnimationFrame(step)
  }
  step()
}

void showProgress()

function showOnly(id: string | null): void {
  for (const name of [
    'loading',
    'ended',
    'result',
    'board',
    'cards',
    'bugs',
    'plant',
  ])
    byId(name).classList.toggle('hidden', name !== id)
  page.kompyouterMenu?.(id !== null && id !== 'loading')
}

function start(): void {
  showOnly(null)
  page.kompyouterStart?.()
}

function showEnded(today: Today): void {
  const ended = today.postState === 'ended'
  const {weekday, month, date} = dayName(today.day)
  byId('ended-day').textContent = ended
    ? `Daily Boot #${today.number} · ${weekday}, ${month} ${date}`
    : ''
  byId('ended-title').textContent = ended
    ? 'This boot has ended'
    : 'This post moved'
  const score = today.you.score
  byId('ended-you').textContent =
    ended && score !== null
      ? `You scored ${number(score)}${today.you.rank ? ` · #${today.you.rank} of ${number(today.players)}` : ''}`
      : ''
  const todayPost = today.todayPost
  const toToday = byId('ended-today')
  toToday.classList.toggle('hidden', todayPost === null)
  toToday.onclick = () => {
    if (todayPost) navigateToPost(todayPost as T3)
  }
  const replay = byId('ended-replay')
  replay.classList.toggle('hidden', !ended)
  byId('ended-replay-label').replaceChildren(
    element('span', '', `Replay Boot #${today.number}`),
    element('span', 'small', '(practice)'),
  )
  replay.onclick = start
  showOnly('ended')
}

function showResult(today: Today, result: RunRsp): void {
  const {score, points, rank, players, streak, wins, counted} = result
  const {weekday, month, date} = dayName(today.day)
  const practice = today.postState !== 'live'
  byId('result-day').textContent = practice
    ? `Practice: Boot #${today.number}`
    : `Daily Boot #${today.number} · ${weekday}, ${month} ${date}`
  byId('result-score').textContent = number(score)
  const standing = rank
    ? `#${rank} of ${number(players)} today`
    : `${number(players)} played today`
  byId('result-rank').textContent = practice
    ? `Not counted · ${number(players)} played Boot #${today.number}`
    : today.you.guest
      ? 'Log in to keep your score'
      : counted || rank === null
        ? `${standing}${streak > 0 ? ` · streak ${streak}` : ''}`
        : `Practice run · ${standing}`
  const colors = districtKeys.map(
    (key, index) =>
      districtColors[districtKeys.indexOf(today.featured ?? key)] ??
      districtColors[index],
  )
  const rows = games.map((name, index) => {
    const won = (points[index] ?? 0) > 0
    const share =
      players > 0 ? Math.round(((wins[index] ?? 0) * 100) / players) : 0
    const row = element('div', 'game')
    const mark = element('span', won ? 'mark' : 'mark lost', won ? '✓' : '✗')
    if (won) mark.style.background = colors[index] ?? ''
    const meter = element('div', 'meter')
    const fill = element('div', '')
    fill.style.width = `${share}%`
    fill.style.background = colors[index] ?? ''
    meter.append(fill)
    row.append(
      mark,
      element('span', 'name', name),
      meter,
      element('span', 'share', `${share}% won`),
    )
    return row
  })
  byId('result-games').replaceChildren(...rows)
  showComment(counted, today.you.commented)
  showRepair(today, result.repair, result.added)
  if (practice) byId('repair').classList.add('hidden')
  byId('open-board').classList.toggle('hidden', practice)
  byId('open-bugs').classList.toggle('hidden', practice)
  owned = result.cards
  showLearned(result.newCard)
  const bonus = bonusLabel()
  const openBugs = byId('open-bugs')
  openBugs.textContent = bonus ?? 'Bugs'
  openBugs.classList.toggle('hot', bonus !== null)
  byId('next-boot').textContent = `Next boot in ${untilNextBoot()}`
  if (practice) byId('practice').textContent = 'Replay again'
  showOnly('result')
}

const districtKeys = [
  'SiliconStreet',
  'OsDiner',
  'NetworkDocks',
  'MemoryLane',
  'CodeLibrary',
]
const districtTitles = [
  'Silicon Street',
  'OS Diner',
  'Network Docks',
  'Memory Lane',
  'Code Library',
]

function showRepair(today: Today, repair: Repair, added: number): void {
  const indexes = today.breaks.map(item => districtKeys.indexOf(item.district))
  byId('repair').classList.toggle('hidden', indexes.length === 0)
  byId('repair-name').textContent =
    indexes.length > 2
      ? `${indexes.length} districts repaired`
      : `${indexes.map(index => districtTitles[index]).join(' and ')} repaired`
  byId('repair-added').textContent =
    added > 0 ? `you added ${added}%` : `${repair.percent}%`
  const fill = byId('repair-fill')
  fill.style.width = `${repair.percent}%`
  fill.style.backgroundColor = districtColors[indexes[0] ?? 0] ?? ''
}

function cardColor(card: Card): string {
  return districtColors[districtKeys.indexOf(card.district)] ?? ''
}

function showLearned(isNew: boolean): void {
  const card = cards?.today
  byId('learned').classList.toggle('hidden', !card)
  if (!card) return
  byId('learned-tile').style.background = cardColor(card)
  byId('learned-number').textContent = `${card.number}`
  byId('learned-new').classList.toggle('hidden', !isNew)
  byId('learned-head').textContent =
    owned.length > 0
      ? `TODAY YOU LEARNED · CARD ${owned.length} OF ${cards?.all.length ?? 0}`
      : 'TODAY YOU LEARNED'
  byId('learned-title').textContent = card.title
  byId('learned-line').replaceChildren(...richText(card.explanation))
  byId('learned-life').replaceChildren(
    element('b', '', 'In real life: '),
    card.inRealLife,
  )
}

function richText(text: string): (string | HTMLElement)[] {
  return text
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .filter(part => part !== '')
    .map(part =>
      part.startsWith('**')
        ? element('b', '', part.slice(2, -2))
        : part.startsWith('`')
          ? element('code', '', part.slice(1, -1))
          : part,
    )
}

function showCards(): void {
  const all = cards?.all ?? []
  byId('cards-count').textContent =
    `${owned.length} of ${all.length} · one new card each day you play`
  const mine = all.filter(card => owned.includes(card.number))
  const missing = all.length - mine.length
  byId('cards-grid').replaceChildren(
    ...mine.map(card => {
      const tile = element('div', 'card')
      tile.style.background = cardColor(card)
      tile.append(
        element('span', 'tile-number', `${card.number}`),
        element('span', 'card-title', card.title),
      )
      return tile
    }),
    ...Array.from({length: missing}, () => element('div', 'card missing', '?')),
  )
  showOnly('cards')
}

function showComment(eligible: boolean, commented: boolean): void {
  const button = byId('comment')
  button.classList.toggle('hidden', !eligible)
  button.classList.toggle('done', commented)
  button.textContent = commented ? 'Score commented' : 'Comment my score'
}

function boardRow(row: BoardRow, unit: string): HTMLElement {
  const entry = element('div', row.you ? 'entry mine' : 'entry')
  const place = element('span', 'place', `${row.rank}`)
  if (!row.you) place.style.background = placeColors[row.rank - 1] ?? '#FFF6DD'
  entry.append(
    place,
    element('span', 'who', row.you ? 'You' : `u/${row.name}`),
    element('span', 'value', `${number(row.value)}${unit}`),
  )
  return entry
}

function showBoard(tab: 'today' | 'streaks'): void {
  byId('tab-today').classList.toggle('on', tab === 'today')
  byId('tab-streaks').classList.toggle('on', tab === 'streaks')
  byId('board-rows').classList.toggle('hidden', !board)
  if (!board) return
  const rows = tab === 'today' ? board.today : board.streaks
  const you = tab === 'today' ? board.youToday : board.youStreak
  const listed = you && !rows.some(row => row.you) ? [...rows, you] : rows
  const unit = tab === 'today' ? '' : 'd'
  byId('board-rows').replaceChildren(
    ...(listed.length > 0
      ? listed.map(row => boardRow(row, unit))
      : [element('div', 'empty', 'No runs yet today.')]),
  )
}

page.kompyouterGameReady = async (
  gameNames: string,
  cardsJson: string,
  bugsJson: string,
) => {
  cards = JSON.parse(cardsJson)
  games = JSON.parse(gameNames)
  const today = await todayLoad
  setCommunity(bugsJson, today.day, today, showOnly)
  if (today.postState !== 'live') {
    if (today.postState === 'ended' && page.kompyouterOpen === 'replay') start()
    else showEnded(today)
    return
  }
  const points = today.you.points
  if (today.you.played && points) {
    showResult(today, {
      counted: true,
      repair: today.repair,
      added: 0,
      score: today.you.score ?? 0,
      points,
      rank: today.you.rank,
      players: today.players,
      streak: today.you.streak,
      best: today.you.best,
      wins: today.wins,
      cards: today.you.cards,
      newCard: false,
    })
    if (page.kompyouterOpen === 'bugs') showBugs()
  } else {
    start()
  }
}

page.kompyouterRunFinished = async (request: string) => {
  const today = await todayLoad
  const run = await getJson<RunRsp>('/api/run', {
    ...(JSON.parse(request) as RunReq),
    card: cards?.today.number,
  })
  showResult(today, run)
}

page.kompyouterBonusFinished = (won: boolean) => {
  void bonusFinished(won)
}

byId('practice').addEventListener('click', start)
byId('open-bugs').addEventListener('click', showBugs)
byId('close-bugs').addEventListener('click', () => showOnly('result'))
byId('play-bonus').addEventListener('click', () => {
  showOnly(null)
  page.kompyouterBonus?.()
})
byId('comment').addEventListener('click', async () => {
  const button = byId('comment')
  if (button.classList.contains('done')) return
  button.classList.add('done')
  const result = await getJson<CommentRsp>('/api/comment', {})
  showComment(true, result.posted)
})
byId('open-board').addEventListener('click', async () => {
  showOnly('board')
  showBoard('today')
  board = await getJson<Board>('/api/board')
  showBoard('today')
})
byId('close-board').addEventListener('click', () => showOnly('result'))
byId('open-cards').addEventListener('click', showCards)
byId('close-cards').addEventListener('click', () => showOnly('result'))
byId('tab-today').addEventListener('click', () => showBoard('today'))
byId('tab-streaks').addEventListener('click', () => showBoard('streaks'))
