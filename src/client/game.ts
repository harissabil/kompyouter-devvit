import {navigateToPost} from '@devvit/web/client'
import type {T3} from '@devvit/web/shared'
import type {
  Board,
  BoardRow,
  CommentRsp,
  OwnedCard,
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
  kompyouterCardArt?: (number: number) => string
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
let owned: OwnedCard[] = []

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

function numberTile(card: Card, isNew: boolean): HTMLElement {
  const tile = element('div', 'tile')
  tile.style.background = cardColor(card)
  if (isNew) tile.append(element('span', 'new', 'NEW'))
  tile.append(element('span', 'tile-number', `${card.number}`))
  return tile
}

const cardArts = new Map<number, string>()

function cardArt(card: Card): HTMLElement {
  const source =
    cardArts.get(card.number) ?? page.kompyouterCardArt?.(card.number) ?? ''
  cardArts.set(card.number, source)
  const image = document.createElement('img')
  image.className = 'card-art'
  image.alt = ''
  image.src = source
  return image
}

function learnedBlock(
  art: HTMLElement,
  card: Card,
  head: string,
): HTMLElement[] {
  const line = element('div', 'learned-line')
  line.append(...richText(card.explanation))
  const life = element('div', 'learned-life')
  life.append(element('b', '', 'In real life: '), card.inRealLife)
  const text = element('div', 'learned-text')
  text.append(
    element('div', 'learned-head', head),
    element('div', 'learned-title', card.title),
    line,
    life,
  )
  return [art, text]
}

function showLearned(isNew: boolean): void {
  const card = cards?.today
  const learned = byId('learned')
  learned.classList.toggle('hidden', !card)
  if (!card) return
  const head =
    owned.length > 0
      ? `TODAY YOU LEARNED · CARD ${owned.length} OF ${cards?.all.length ?? 0}`
      : 'TODAY YOU LEARNED'
  learned.replaceChildren(...learnedBlock(numberTile(card, isNew), card, head))
}

function showDetail(children: HTMLElement[]): void {
  const close = element('span', 'back close')
  close.setAttribute('aria-label', 'Close')
  close.innerHTML =
    '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M4 4L16 16M16 4L4 16" stroke="#1A1423" stroke-width="4" stroke-linecap="round"/></svg>'
  close.addEventListener('click', closeDetail)
  byId('card-detail-body').replaceChildren(close, ...children)
  byId('card-detail').classList.remove('hidden')
}

function closeDetail(): boolean {
  const detail = byId('card-detail')
  if (detail.classList.contains('hidden')) return false
  detail.classList.add('hidden')
  return true
}

function lockedBlock(): HTMLElement[] {
  const tile = element('div', 'tile locked')
  tile.append(element('span', 'tile-number', '?'))
  const text = element('div', 'learned-text')
  text.append(
    element('div', 'learned-line', 'Play a day with this concept to unlock it'),
  )
  return [tile, text]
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
  const mine = all.flatMap(card => {
    const learned = owned.find(own => own.number === card.number)
    return learned ? [{card, boot: learned.boot}] : []
  })
  const missing = all.length - mine.length
  byId('cards-grid').replaceChildren(
    ...mine.map(({card, boot}) => {
      const tile = element('div', 'card')
      tile.style.background = cardColor(card)
      tile.append(cardArt(card), element('span', 'card-title', card.title))
      tile.addEventListener('click', () =>
        showDetail(
          learnedBlock(
            cardArt(card),
            card,
            boot === null
              ? `CARD ${card.number} OF ${all.length}`
              : `Learned on Boot #${boot}`,
          ),
        ),
      )
      return tile
    }),
    ...Array.from({length: missing}, () => {
      const tile = element('div', 'card missing', '?')
      tile.addEventListener('click', () => showDetail(lockedBlock()))
      return tile
    }),
  )
  closeDetail()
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
byId('close-cards').addEventListener('click', () => {
  if (!closeDetail()) showOnly('result')
})
byId('card-detail').addEventListener('click', event => {
  if (!byId('card-detail-body').contains(event.target as Node)) closeDetail()
})
addEventListener('keydown', event => {
  if (event.key === 'Escape') closeDetail()
})
byId('tab-today').addEventListener('click', () => showBoard('today'))
byId('tab-streaks').addEventListener('click', () => showBoard('streaks'))
