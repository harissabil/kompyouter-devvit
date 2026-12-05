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

function row(name: string, status: string): string {
  return `> ${name.padEnd(16, '.')} ${status}`
}

function lines(today: Today): HTMLElement[] {
  const {fullWeekday, month, date} = dayName(today.day)
  const stamp =
    `${fullWeekday}: ${today.difficulty} · ${month} ${date}`.toUpperCase()
  const head = [
    element('div', 'line head', `KOMPYOUTER BIOS    BOOT #${today.number}`),
  ]
  const players = element(
    'div',
    'line players',
    `${number(today.players)} ${today.players === 1 ? 'player' : 'players'} today`,
  )
  if (today.you.fresh) {
    return [
      ...head,
      element('div', 'line head gap', stamp),
      ...[
        'new user detected',
        '5 tiny jobs inside a computer',
        'about 1 minute',
        "tap. swipe. don't panic.",
      ].map(text => element('div', 'line row', `> ${text}`)),
      players,
    ]
  }
  const points = today.you.points
  if (today.you.played && points) {
    return [
      ...head,
      element('div', 'line head gap', `${stamp} · YOUR RUN`),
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
    ]
  }
  return [
    ...head,
    element('div', 'line head gap', stamp),
    ...districts.map(name => element('div', 'line row', row(name, 'OK'))),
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

function show(today: Today): void {
  const shown = today.ended ? showEnded(today) : lines(today)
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
