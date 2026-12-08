import {navigateToPost, requestExpandedMode} from '@devvit/web/client'
import type {T3} from '@devvit/web/shared'
import type {Today} from '../shared/api.ts'
import {
  byId,
  dayName,
  districts,
  element,
  fitStage,
  loadToday,
  number,
  untilNextBoot,
} from './common.ts'

const LINE_MILLIS = 230
const card = byId('card')
const log = byId('log')
const action = byId('action')
const actionLabel = byId('action-label')
const results = byId('results')
const replay = byId('replay')
const keys = byId('keys')
const vote = byId('vote')
const footer = byId('footer')

fitStage(card, 440, 600)
drawBackdrop(byId('backdrop'))
let todayPost: string | null = null
let audio: AudioContext | null = null

function keyClick(): void {
  audio ??= new AudioContext()
  const tone = audio.createOscillator()
  const gain = audio.createGain()
  const now = audio.currentTime
  tone.type = 'square'
  tone.frequency.setValueAtTime(1800, now)
  tone.frequency.exponentialRampToValueAtTime(600, now + 0.03)
  gain.gain.setValueAtTime(0.06, now)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05)
  tone.connect(gain).connect(audio.destination)
  tone.start(now)
  tone.stop(now + 0.06)
}

function open(event: MouseEvent | KeyboardEvent, key: HTMLElement): void {
  const mouse = event as MouseEvent
  if (key === action && todayPost) navigateToPost(todayPost as T3)
  else if (key === vote) requestExpandedMode(mouse, 'bugs')
  else if (key === replay) requestExpandedMode(mouse, 'replay')
  else requestExpandedMode(mouse, 'game')
}

for (const key of [action, replay, results, vote]) {
  key.addEventListener('pointerdown', () => {
    key.classList.add('down')
    keyClick()
  })
  for (const up of ['pointerup', 'pointerleave', 'pointercancel']) {
    key.addEventListener(up, () => key.classList.remove('down'))
  }
  key.addEventListener('click', event => open(event, key))
}

const shortcuts: Record<string, HTMLElement[]> = {
  Enter: [action],
  Tab: [replay, results],
  ' ': [vote],
}
addEventListener('keydown', event => {
  const key = shortcuts[event.key]?.find(
    candidate => !candidate.classList.contains('hidden'),
  )
  if (!key || event.repeat) return
  event.preventDefault()
  key.classList.add('down')
  keyClick()
  setTimeout(() => key.classList.remove('down'), 120)
  open(event, key)
})

function drawBackdrop(svg: Element): void {
  const arrow = 'M0 0 L0 64 L16 49 L28 75 L40 70 L28 44 L50 44 Z'
  const arrows = [
    [30, 60, -12, 1.4],
    [360, 40, 14, 1],
    [380, 300, -8, 1.6],
    [10, 360, 18, 1],
  ]
    .map(
      ([x, y, turn, size]) =>
        `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})" opacity="0.55"><path d="${arrow}" fill="#2A8E6B"/></g>`,
    )
    .join('')
  const pixels = [13, 11, 9, 7, 5, 3]
    .map((size, row) => {
      const y = 600 - row * 19 - size / 2
      const shift = row % 2 === 0 ? 0 : 10
      return Array.from(
        {length: 24},
        (_, column) =>
          `<rect x="${column * 20 + shift - size / 2}" y="${y}" width="${size}" height="${size}" fill="#2A8E6B"/>`,
      ).join('')
    })
    .join('')
  svg.innerHTML = `<rect width="440" height="600" fill="#1F7A5C"/>${arrows}${pixels}
<rect x="185" y="400" width="70" height="60" fill="#E9DFC7" stroke="#1A1423" stroke-width="7"/>
<rect x="38" y="20" width="368" height="392" rx="30" fill="#1A1423"/>
<rect x="34" y="12" width="372" height="392" rx="30" fill="#E9DFC7" stroke="#1A1423" stroke-width="8"/>
<rect x="52" y="30" width="336" height="340" rx="16" fill="#141019" stroke="#1A1423" stroke-width="6"/>
<rect x="54" y="34" width="332" height="334" fill="url(#scan)"/>
<defs><pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect y="2" width="4" height="1.5" fill="#FFFFFF" opacity="0.035"/></pattern></defs>
<circle cx="372" cy="387" r="7" fill="#A0F159" stroke="#1A1423" stroke-width="4"/>
<rect x="20" y="452" width="406" height="112" rx="22" fill="#1A1423"/>
<rect x="16" y="446" width="408" height="110" rx="22" fill="#CFC3A6" stroke="#1A1423" stroke-width="7"/>`
}

const districtKeys = [
  'SiliconStreet',
  'OsDiner',
  'NetworkDocks',
  'MemoryLane',
  'CodeLibrary',
]
const METER_BLOCKS = 10

function row(name: string, status: string): string {
  return `> ${name.padEnd(16, '.')} ${status}`
}

function brokenRow(name: string): HTMLElement {
  const line = element('div', 'line row err')
  const label = element('span', 'glitched')
  label.append(element('span', 'echo', name), element('span', 'name', name))
  line.append('> ', label, `${'.'.repeat(Math.max(0, 16 - name.length))} ERR`)
  return line
}

function meter(percent: number): HTMLElement {
  const line = element('div', 'line meter', 'REPAIRED')
  const blocks = element('span', 'blocks')
  for (let block = 0; block < METER_BLOCKS; block++) {
    blocks.append(
      element('span', block < Math.round(percent / 10) ? 'block on' : 'block'),
    )
  }
  line.append(blocks, `${percent}%`)
  return line
}

const GLITCH_LINE_CHARS = 25

function glitchLines(text: string): HTMLElement[] {
  const full = `glitch: ${text}_`
  const cut = full.lastIndexOf(' ', GLITCH_LINE_CHARS)
  if (full.length <= GLITCH_LINE_CHARS || cut < 0)
    return [element('div', 'line glitch', full)]
  return [
    element('div', 'line glitch', full.slice(0, cut)),
    element('div', 'line glitch more', full.slice(cut + 1)),
  ]
}

const twistLines: Record<string, string> = {
  Mirror: 'mirrored it. good luck',
  UpsideDown: 'flipped it. hold your phone weird',
  Blink: 'turned the lights off. sometimes',
  DoubleTime: "made it faster. you're welcome",
}

function beforeLine(today: Today): string {
  if (today.difficulty === 'Glitch Day') return "glitch day. everything's mine"
  if (today.breaks.length === 2) return 'broke two this time. greedy? yes'
  return twistLines[today.breaks[0]?.twist ?? ''] ?? ''
}

function afterLine(percent: number): string {
  if (percent >= 100) return "fine. it's fixed. tomorrow i'm back"
  if (percent >= 80) return `${percent}% fixed?? rude`
  if (percent >= 50) return "ok that's... a lot of you"
  return 'barely a scratch'
}

function bugLine(today: Today): HTMLElement[] {
  if (today.bonus)
    return [element('div', 'line bug', `> bonus bug by u/${today.bonus.name}`)]
  if (today.bugs.candidates.length > 0)
    return [element('div', 'line bug', '> new bugs up for a vote')]
  return []
}

function lines(today: Today): HTMLElement[] {
  const {weekday, fullWeekday, month, date} = dayName(today.day)
  const brokenKeys = new Set(today.breaks.map(item => item.district))
  const keys = districtKeys.map(key => today.featured ?? key)
  const names = keys.map((key, index) => {
    const name = districts[districtKeys.indexOf(key)] ?? ''
    return today.featured ? `${name} ${index + 1}` : name
  })
  const broken = new Set(
    keys.flatMap((key, index) => (brokenKeys.has(key) ? [index] : [])),
  )
  const head = element(
    'div',
    'line head',
    `KOMPYOUTER BIOS    BOOT #${today.number}`,
  )
  const stamp = element(
    'div',
    'line head gap',
    `${weekday} ${month} ${date} `.toUpperCase(),
  )
  stamp.append(
    element('span', 'tag', `${fullWeekday}: ${today.difficulty}`.toUpperCase()),
  )
  const players = element(
    'div',
    'line players',
    today.players === 0
      ? 'be the first today'
      : `${number(today.players)} ${today.players === 1 ? 'player' : 'players'} ${today.breaks.length > 0 ? 'fixing it ' : ''}today`,
  )
  const brokenRows = districts
    .filter((_, index) => brokenKeys.has(districtKeys[index] ?? ''))
    .map(brokenRow)
  const repair = today.breaks.length > 0 ? [meter(today.repair.percent)] : []
  const points = today.you.points
  if (today.you.played && points) {
    return [
      head,
      stamp,
      ...names.map((name, index) => {
        const scored = points[index] ?? 0
        return element(
          'div',
          scored > 0 ? 'line row' : 'line row err',
          row(name, scored > 0 ? `+${scored}` : '✗'),
        )
      }),
      element(
        'div',
        'line score',
        `SCORE ${number(today.you.score ?? 0)}   RANK #${today.you.rank ?? '-'}`,
      ),
      ...(today.breaks.length > 0
        ? glitchLines(afterLine(today.repair.percent))
        : []),
      ...repair,
      ...bugLine(today),
    ]
  }
  if (today.you.fresh) {
    return [
      head,
      stamp,
      ...[
        'new user detected',
        '5 tiny jobs, faster each one',
        'about 1 minute',
        "tap. swipe. don't panic.",
      ].map(text => element('div', 'line row', `> ${text}`)),
      ...brokenRows,
      ...(brokenRows.length > 0 ? glitchLines('hi new person') : []),
      players,
    ]
  }
  return [
    head,
    stamp,
    ...names.map((name, index) =>
      broken.has(index)
        ? brokenRow(name)
        : element('div', 'line row', row(name, 'OK')),
    ),
    ...(today.breaks.length > 0 ? glitchLines(beforeLine(today)) : []),
    ...repair,
    players,
    ...bugLine(today),
  ]
}

function pointToToday(today: Today): void {
  todayPost = today.todayPost
  action.classList.toggle('hidden', todayPost === null)
  actionLabel.textContent = "Play today's boot"
  keys.classList.add('pair')
}

function showEnded(today: Today): HTMLElement[] {
  const {weekday, month, date} = dayName(today.day)
  pointToToday(today)
  replay.classList.remove('hidden')
  byId('replay-label').replaceChildren(
    element('span', '', `Replay Boot #${today.number}`),
    element('span', 'small', '(practice)'),
  )
  footer.textContent = today.top
    ? `best: u/${today.top.name} · ${number(today.top.score)}`
    : ''
  const score = today.you.score
  return [
    element('div', 'line head', `KOMPYOUTER BIOS    BOOT #${today.number}`),
    element(
      'div',
      'line head gap',
      `${weekday} ${month} ${date}`.toUpperCase(),
    ),
    element('div', 'line row', '> this boot has ended'),
    ...(score === null
      ? []
      : [
          element(
            'div',
            'line row',
            `> you: ${number(score)}${today.you.rank ? ` · #${today.you.rank} of ${number(today.players)}` : ''}`,
          ),
        ]),
    element(
      'div',
      'line players',
      `${number(today.players)} ${today.players === 1 ? 'player' : 'players'} booted it`,
    ),
  ]
}

function showMoved(today: Today): HTMLElement[] {
  pointToToday(today)
  footer.textContent = ''
  return [
    element('div', 'line head', 'KOMPYOUTER BIOS'),
    element('div', 'line row gap', '> this post moved'),
  ]
}

const glitchSvg = `<svg id="glitch" width="440" height="600" viewBox="0 0 440 600" aria-hidden="true">
<g transform="translate(398 300) rotate(12) scale(0.2899) translate(-124 -304)">
<path d="M40 270 L30 140 L60 160 L72 70 L102 110 L130 28 L152 100 L192 60 L198 150 L232 128 L222 270 Z" fill="#33E1FF" transform="translate(-14 6)"/>
<path d="M40 270 L30 140 L60 160 L72 70 L102 110 L130 28 L152 100 L192 60 L198 150 L232 128 L222 270 Z" fill="#FF3FA4" stroke="#1A1423" stroke-width="10" stroke-linejoin="round"/>
<rect x="70" y="276" width="18" height="18" fill="#FF3FA4" stroke="#1A1423" stroke-width="5"/>
<rect x="118" y="290" width="14" height="14" fill="#33E1FF" stroke="#1A1423" stroke-width="5"/>
<rect x="170" y="280" width="18" height="18" fill="#FF3FA4" stroke="#1A1423" stroke-width="5"/>
<path d="M80 130 L112 142 M188 130 L156 142" stroke="#1A1423" stroke-width="9" stroke-linecap="round"/>
<path d="M88 150 L110 148 L106 162 Z M180 150 L158 148 L162 162 Z" fill="#FFF6DD" stroke="#1A1423" stroke-width="6" stroke-linejoin="round"/>
<path d="M92 190 Q134 206 176 184" fill="none" stroke="#1A1423" stroke-width="8" stroke-linecap="round"/>
<path d="M150 196 L156 206 L162 194" fill="#FFF6DD" stroke="#1A1423" stroke-width="4"/>
</g></svg>`

function show(today: Today): void {
  const live = today.postState === 'live'
  const shown =
    today.postState === 'ended'
      ? showEnded(today)
      : today.postState === 'moved'
        ? showMoved(today)
        : lines(today)
  const firstError = shown.findIndex(line => line.querySelector('.glitched'))
  if (live && !today.you.played && firstError >= 0) {
    card.insertAdjacentHTML('beforeend', glitchSvg)
    byId('glitch').style.animationDelay = `${firstError * LINE_MILLIS}ms`
  }
  shown.forEach((line, index) => {
    line.style.animationDelay = `${index * LINE_MILLIS}ms`
    log.append(line)
  })
  byId('cursor').remove()
  const settle = `${shown.length * LINE_MILLIS}ms`
  if (!live) {
    action.style.animationDelay = settle
    replay.style.animationDelay = settle
  } else if (today.you.played) {
    results.classList.remove('hidden')
    results.style.animationDelay = settle
    vote.classList.remove('hidden')
    vote.style.animationDelay = settle
    footer.textContent = `${today.you.streak > 0 ? `streak ${today.you.streak} · ` : ''}next boot in ${untilNextBoot()}`
  } else {
    action.classList.remove('hidden')
    actionLabel.textContent = today.you.fresh ? 'Boot me up' : 'Fix it!'
    action.style.animationDelay = settle
    footer.textContent = today.you.fresh
      ? today.yesterday
        ? `yesterday's best: u/${today.yesterday.name} · ${number(today.yesterday.score)}`
        : ''
      : `streak ${today.you.streak} · best ${number(today.you.best)}${today.you.cards.length > 0 ? ` · ${today.you.cards.length} of 30 cards` : ''}`
  }
  footer.style.animationDelay = settle
  card.classList.add('booting')
  setTimeout(
    () => card.classList.add('booted'),
    shown.length * LINE_MILLIS + 400,
  )
}

async function preloadGame(): Promise<void> {
  const files = await (await fetch('game/files.json')).json()
  for (const file of files as {path: string}[])
    await fetch(file.path, {priority: 'low'} as RequestInit)
}

const visible = new Promise<void>(resolve => {
  new IntersectionObserver((entries, observer) => {
    if (entries.some(entry => entry.isIntersecting)) {
      observer.disconnect()
      resolve()
    }
  }).observe(card)
})

const today = loadToday()
await visible
show(await today)
await preloadGame()
