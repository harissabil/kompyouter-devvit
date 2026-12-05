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
  report,
  resourceTimings,
  untilNextBoot,
} from './common.ts'

const LINE_MILLIS = 230
const card = byId('card')
const log = byId('log')
const action = byId('action')
const actions = byId('actions')
const footer = byId('footer')

fitStage(card, 440, 600)
drawBackdrop(byId('backdrop'))
let todayPost: string | null = null
for (const button of [action, byId('results')]) {
  button.addEventListener('click', event => {
    if (todayPost) navigateToPost(todayPost as T3)
    else requestExpandedMode(event, 'game')
  })
}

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
<rect x="170" y="506" width="100" height="40" fill="#E9DFC7" stroke="#1A1423" stroke-width="7"/>
<rect x="120" y="540" width="200" height="22" rx="10" fill="#E9DFC7" stroke="#1A1423" stroke-width="7"/>
<rect x="16" y="20" width="408" height="492" rx="34" fill="#1A1423"/>
<rect x="14" y="14" width="408" height="492" rx="34" fill="#E9DFC7" stroke="#1A1423" stroke-width="8"/>
<rect x="34" y="34" width="368" height="404" rx="18" fill="#141019" stroke="#1A1423" stroke-width="6"/>
<rect x="36" y="38" width="364" height="398" fill="url(#scan)"/>
<defs><pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect y="2" width="4" height="1.5" fill="#FFFFFF" opacity="0.035"/></pattern></defs>
<circle cx="390" cy="470" r="9" fill="#A0F159" stroke="#1A1423" stroke-width="4"/>
<rect x="44" y="462" width="60" height="14" rx="7" fill="#CFC3A6" stroke="#1A1423" stroke-width="4"/>`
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

function glitchLine(text: string): HTMLElement {
  return element('div', 'line glitch', `glitch: ${text}_`)
}

const twistLines: Record<string, string> = {
  Mirror: 'mirrored it. good luck',
  UpsideDown: 'flipped it. hold your phone weird',
  Blink: 'turned the lights off. sometimes',
  DoubleTime: "made it faster. you're welcome",
}

function beforeLine(today: Today): string {
  if (today.breaks.length > 1) return 'broke two this time. greedy? yes'
  return twistLines[today.breaks[0]?.twist ?? ''] ?? ''
}

function afterLine(percent: number): string {
  if (percent >= 100) return "fine. it's fixed. tomorrow i'm back"
  if (percent >= 80) return `${percent}% fixed?? rude`
  if (percent >= 50) return "ok that's... a lot of you"
  return 'barely a scratch'
}

function lines(today: Today): HTMLElement[] {
  const {weekday, fullWeekday, month, date} = dayName(today.day)
  const broken = new Set(
    today.breaks.map(item => districtKeys.indexOf(item.district)),
  )
  const head = element(
    'div',
    'line head',
    `KOMPYOUTER BIOS    BOOT #${today.number}`,
  )
  const stamp = element(
    'div',
    'line head gap',
    `${fullWeekday}: ${today.difficulty} · ${month} ${date}`.toUpperCase(),
  )
  const players = element(
    'div',
    'line players',
    `${number(today.players)} ${today.players === 1 ? 'player' : 'players'} ${today.breaks.length > 0 ? 'fixing it ' : ''}today`,
  )
  const brokenRows = districts
    .filter((_, index) => broken.has(index))
    .map(brokenRow)
  const repair = today.breaks.length > 0 ? [meter(today.repair.percent)] : []
  const points = today.you.points
  if (today.you.played && points) {
    return [
      head,
      element(
        'div',
        'line head gap',
        `${weekday} ${month} ${date} · YOUR RUN`.toUpperCase(),
      ),
      ...districts.map((name, index) => {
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
        ? [glitchLine(afterLine(today.repair.percent))]
        : []),
      ...repair,
    ]
  }
  if (today.you.fresh) {
    return [
      head,
      stamp,
      ...[
        'new user detected',
        '5 tiny jobs inside a computer',
        'about 1 minute',
        "tap. swipe. don't panic.",
      ].map(text => element('div', 'line row', `> ${text}`)),
      ...brokenRows,
      ...(brokenRows.length > 0 ? [glitchLine('hi new person')] : []),
      players,
    ]
  }
  return [
    head,
    stamp,
    ...districts.map((name, index) =>
      broken.has(index)
        ? brokenRow(name)
        : element('div', 'line row', row(name, 'OK')),
    ),
    ...(today.breaks.length > 0 ? [glitchLine(beforeLine(today))] : []),
    ...repair,
    players,
  ]
}

function showEnded(today: Today): HTMLElement[] {
  const {weekday, month, date} = dayName(today.day)
  todayPost = today.todayPost
  action.classList.toggle('hidden', todayPost === null)
  action.textContent = "Today's boot"
  footer.textContent = today.top
    ? `best: u/${today.top.name} · ${number(today.top.score)}`
    : ''
  return [
    element('div', 'line head', `KOMPYOUTER BIOS    BOOT #${today.number}`),
    element(
      'div',
      'line head gap',
      `${weekday} ${month} ${date}`.toUpperCase(),
    ),
    element('div', 'line row', '> this boot has ended'),
    element(
      'div',
      'line players',
      `${number(today.players)} ${today.players === 1 ? 'player' : 'players'} booted it`,
    ),
  ]
}

const glitchSvg = `<svg id="glitch" width="440" height="600" viewBox="0 0 440 600" aria-hidden="true">
<g transform="translate(392 330) rotate(12) scale(0.3333) translate(-124 -304)">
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
  const shown = today.ended ? showEnded(today) : lines(today)
  const firstError = shown.findIndex(line => line.querySelector('.glitched'))
  if (!today.ended && !today.you.played && firstError >= 0) {
    card.insertAdjacentHTML('beforeend', glitchSvg)
    byId('glitch').style.animationDelay = `${firstError * LINE_MILLIS}ms`
  }
  shown.forEach((line, index) => {
    line.style.animationDelay = `${index * LINE_MILLIS}ms`
    log.append(line)
  })
  byId('cursor').remove()
  const settle = `${shown.length * LINE_MILLIS}ms`
  if (today.ended) {
    action.style.animationDelay = settle
  } else if (today.you.played) {
    actions.classList.remove('hidden')
    actions.style.animationDelay = settle
    footer.textContent = `${today.you.streak > 0 ? `streak ${today.you.streak} · ` : ''}next boot in ${untilNextBoot()}`
  } else {
    action.classList.remove('hidden')
    action.classList.toggle('new', today.you.fresh)
    action.textContent = today.you.fresh ? 'Boot me up' : 'Fix it!'
    action.style.animationDelay = settle
    footer.textContent = today.you.fresh
      ? today.yesterday
        ? `yesterday's best: u/${today.yesterday.name} · ${number(today.yesterday.score)}`
        : ''
      : `streak ${today.you.streak} · best ${number(today.you.best)}`
  }
  footer.style.animationDelay = settle
  card.classList.add('booting')
  setTimeout(
    () => card.classList.add('booted'),
    shown.length * LINE_MILLIS + 400,
  )
}

async function preloadGame(): Promise<void> {
  const started = performance.now()
  const files = await (await fetch('game/files.json')).json()
  for (const file of files as {path: string}[])
    await fetch(file.path, {priority: 'low'} as RequestInit)
  report(
    `preload ${Math.round(performance.now() - started)}ms ${resourceTimings()}`,
  )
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
