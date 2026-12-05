import type {Today} from '../shared/api.ts'

export const districts = [
  'SILICON STREET',
  'OS DINER',
  'NETWORK DOCKS',
  'MEMORY LANE',
  'CODE LIBRARY',
]
export const districtColors = [
  '#FFD23F',
  '#FF8A3D',
  '#3DA5FF',
  '#8B6CF6',
  '#2EC4B6',
]
const months = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]
const weekdays = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
]

export function fitStage(
  stage: HTMLElement,
  width: number,
  height: number,
): void {
  const page = document.documentElement
  new ResizeObserver(() => {
    const scale = Math.min(page.clientWidth / width, page.clientHeight / height)
    stage.style.transform = `scale(${scale}) translate(-50%, -50%)`
  }).observe(page)
}

export async function getJson<T>(path: string, body?: unknown): Promise<T> {
  const rsp = await fetch(
    path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify(body),
        },
  )
  if (!rsp.ok) throw Error(`${path} ${rsp.status}`)
  return (await rsp.json()) as T
}

export function loadToday(): Promise<Today> {
  return getJson<Today>('/api/today')
}

export function dayName(day: number): {
  weekday: string
  fullWeekday: string
  month: string
  date: number
} {
  const date = new Date(day * 86_400_000)
  return {
    weekday: (weekdays[date.getUTCDay()] ?? '').slice(0, 3),
    fullWeekday: weekdays[date.getUTCDay()] ?? '',
    month: months[date.getUTCMonth()] ?? '',
    date: date.getUTCDate(),
  }
}

export function untilNextBoot(now: number = Date.now()): string {
  const left = 86_400_000 - (now % 86_400_000)
  const hours = Math.floor(left / 3_600_000)
  const minutes = Math.floor((left % 3_600_000) / 60_000)
  return `${hours}h ${minutes}m`
}

export function number(value: number): string {
  return value.toLocaleString('en-US')
}

export function element(
  tag: string,
  className: string,
  text = '',
): HTMLElement {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

export function byId(id: string): HTMLElement {
  const node = document.getElementById(id)
  if (!node) throw Error(`missing #${id}`)
  return node
}

export function report(text: string): void {
  void fetch('/api/log', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({page: location.pathname, text}),
  })
}

export function resourceTimings(): string {
  return performance
    .getEntriesByType('resource')
    .map(entry => entry as PerformanceResourceTiming)
    .filter(entry => entry.decodedBodySize > 100_000)
    .map(
      entry =>
        `${entry.name.split('/').pop()} ${Math.round(entry.duration)}ms wire=${entry.transferSize} body=${entry.encodedBodySize}/${entry.decodedBodySize}`,
    )
    .join(' | ')
}

export function pageTimings(): string {
  const [navigation] = performance.getEntriesByType(
    'navigation',
  ) as PerformanceNavigationTiming[]
  const paints = performance
    .getEntriesByType('paint')
    .map(entry => `${entry.name}=${Math.round(entry.startTime)}`)
    .join(' ')
  return navigation
    ? `response=${Math.round(navigation.responseEnd)} dom=${Math.round(navigation.domContentLoadedEventEnd)} ${paints}`
    : paints
}
