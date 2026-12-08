import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import type {AddressInfo, Server} from 'node:net'
import {after, before, beforeEach, test} from 'node:test'
import {type Context, reddit, redis, runWithContext} from '@devvit/web/server'
import {
  type Board,
  Endpoint,
  type ErrorRsp,
  type FoundRsp,
  type PlantRsp,
  type RunReq,
  type RunRsp,
  type Today,
  type VoteRsp,
} from '../shared/api.ts'
import {bootNumber, markFirstDay} from './boots.ts'
import {
  breaksOf,
  difficultyOf,
  districtOrder,
  districtsOf,
  featuredOf,
  NO_REPEAT_FROM,
  scheduleOf,
  utcDay,
} from './calendar.ts'
import {scoreLine} from './comments.ts'
import {gameMillis} from './daily.ts'
import {postTitle} from './posts.ts'
import {fixedLine, REPAIR_GOAL, repairOf} from './repair.ts'
import {onReq} from './server.ts'
import {PRIVACY} from './wiki.ts'

let server: Server
let serverURL: string
let player: Record<string, unknown> = {userId: 't2_ada', username: 'ada'}
let failNextUserComment = false
const strings = new Map<string, string>()
const hashes = new Map<string, Map<string, string>>()
const sorted = new Map<string, Map<string, number>>()
const original = {...redis}
const originalReddit = {...reddit}
const comments: {id: string; text: string; runAs?: string}[] = []
const posts: {title: string; postData: unknown; stickied?: number}[] = []
const pinned = new Set<string>()
const removedPosts = new Set<string>()
const wiki = new Map<string, string>()

function hash(key: string): Map<string, string> {
  const found = hashes.get(key) ?? new Map<string, string>()
  hashes.set(key, found)
  return found
}

function zset(key: string): Map<string, number> {
  const found = sorted.get(key) ?? new Map<string, number>()
  sorted.set(key, found)
  return found
}

function ascending(key: string): string[] {
  return [...zset(key).entries()]
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
    .map(([member]) => member)
}

before(async () => {
  Object.assign(redis, {
    get: async (key: string) => strings.get(key),
    set: async (key: string, value: string, options?: {nx?: boolean}) => {
      if (!(options?.nx && strings.has(key))) strings.set(key, value)
      return 'OK'
    },
    del: async (...keys: string[]) => {
      for (const key of keys) {
        strings.delete(key)
        hashes.delete(key)
        sorted.delete(key)
      }
    },
    hGetAll: async (key: string) => Object.fromEntries(hash(key)),
    hGet: async (key: string, field: string) => hash(key).get(field),
    hSet: async (key: string, values: Record<string, string>) => {
      for (const [field, value] of Object.entries(values))
        hash(key).set(field, value)
      return Object.keys(values).length
    },
    hDel: async (key: string, fields: string[]) =>
      fields.filter(field => hash(key).delete(field)).length,
    hSetNX: async (key: string, field: string, value: string) => {
      if (hash(key).has(field)) return 0
      hash(key).set(field, value)
      return 1
    },
    hIncrBy: async (key: string, field: string, amount: number) => {
      const value = Number(hash(key).get(field) ?? 0) + amount
      hash(key).set(field, `${value}`)
      return value
    },
    zAdd: async (
      key: string,
      ...members: {member: string; score: number}[]
    ) => {
      for (const entry of members) zset(key).set(entry.member, entry.score)
      return members.length
    },
    zCard: async (key: string) => zset(key).size,
    zScore: async (key: string, member: string) => zset(key).get(member),
    zRank: async (key: string, member: string) => {
      const index = ascending(key).indexOf(member)
      return index < 0 ? undefined : index
    },
    zRange: async (
      key: string,
      start: number,
      stop: number,
      options: {reverse?: boolean},
    ) => {
      const members = ascending(key)
      if (options.reverse) members.reverse()
      return members
        .slice(start, stop + 1)
        .map(member => ({member, score: zset(key).get(member) ?? 0}))
    },
  })
  Object.assign(reddit, {
    submitComment: async (options: {
      id: string
      text: string
      runAs?: string
    }) => {
      if (options.runAs === 'USER' && failNextUserComment) {
        failNextUserComment = false
        throw new Error('reddit is down')
      }
      comments.push(options)
      return {id: `t1_${comments.length}`, distinguish: async () => {}}
    },
    submitCustomPost: async (options: {title: string; postData: unknown}) => {
      const post = {...options, stickied: undefined as number | undefined}
      posts.push(post)
      return {
        id: `t3_post${posts.length}`,
        url: `https://reddit.test/post${posts.length}`,
        sticky: async (slot: number) => {
          post.stickied = slot
        },
      }
    },
    getPostById: async (id: string) => ({
      id,
      url: `https://reddit.test/${id.slice(3)}`,
      authorId: 't2_app',
      stickied: pinned.has(id),
      removed: removedPosts.has(id),
      remove: async () => {
        if (removedPosts.has(id)) throw new Error('removed twice')
        removedPosts.add(id)
      },
      unsticky: async () => {
        pinned.delete(id)
      },
    }),
    getWikiPages: async () => [...wiki.keys()],
    createWikiPage: async (options: {page: string; content: string}) => {
      wiki.set(options.page, options.content)
    },
    updateWikiPage: async (options: {page: string; content: string}) => {
      wiki.set(options.page, options.content)
    },
  })
  server = createServer(async (req, rsp) => {
    await runWithContext(
      {
        appName: 'kompyouter',
        postId: 't3_123',
        ...player,
      } as unknown as Context,
      () => onReq(req, rsp),
    )
  })
  await new Promise<void>(resolve =>
    server.listen(0, '127.0.0.1', () => resolve()),
  )
  serverURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

after(async () => {
  Object.assign(redis, original)
  Object.assign(reddit, originalReddit)
  await new Promise<void>((resolve, reject) =>
    server.close(err => (err ? reject(err) : resolve())),
  )
})

beforeEach(() => {
  comments.length = 0
  posts.length = 0
  pinned.clear()
  removedPosts.clear()
  wiki.clear()
  strings.clear()
  hashes.clear()
  sorted.clear()
  player = {userId: 't2_ada', username: 'ada'}
  failNextUserComment = false
})

async function get<T>(endpoint: Endpoint): Promise<T> {
  return (await fetch(`${serverURL}/${endpoint}`)).json() as Promise<T>
}

async function post<T>(endpoint: Endpoint, body: unknown): Promise<T> {
  const rsp = await fetch(`${serverURL}/${endpoint}`, {
    body: JSON.stringify(body),
    headers: {'Content-Type': 'application/json'},
    method: 'POST',
  })
  return rsp.json() as Promise<T>
}

async function plantedEarlier(
  daysAgo: number,
  userId: string,
  name: string,
): Promise<string> {
  const day = utcDay() - daysAgo
  const id = `${day}:${userId}`
  await redis.hSet('bugs:plants', {
    [id]: JSON.stringify({
      userId,
      name,
      plant: {program: 1, chip: 2, piece: 0},
      day,
    }),
  })
  return id
}

async function run(wonAll: boolean, card?: number): Promise<RunRsp> {
  const req: RunReq = {
    day: utcDay(),
    card,
    results: [0, 1, 2, 3, 4].map(index => ({
      won: wonAll || index !== 2,
      millisLeft: gameMillis(utcDay(), index) / 2,
    })),
  }
  const rsp = await fetch(`${serverURL}/${Endpoint.Run}`, {
    body: JSON.stringify(req),
    headers: {'Content-Type': 'application/json'},
    method: 'POST',
  })
  return rsp.json() as Promise<RunRsp>
}

test('a first visit is fresh and has no result', async () => {
  const today = await get<Today>(Endpoint.Today)
  assert.equal(today.you.fresh, true)
  assert.equal(today.you.played, false)
  assert.equal(today.players, 0)
})

test('only the first run of the day counts', async () => {
  const first = await run(false)
  assert.equal(first.counted, true)
  const half = Math.floor((300 * difficultyOf(utcDay()).percent + 50) / 100)
  assert.equal(first.score, 4 * half)
  assert.deepEqual(first.points, [half, half, 0, half, half])
  assert.equal(first.rank, 1)
  assert.equal(first.streak, 1)
  const practice = await run(true)
  assert.equal(practice.counted, false)
  assert.equal(practice.score, 5 * half)
  assert.equal(practice.best, 4 * half)
  const today = await get<Today>(Endpoint.Today)
  assert.equal(today.you.played, true)
  assert.equal(today.you.score, 4 * half)
  assert.deepEqual(today.wins, [1, 1, 0, 1, 1])
})

test('the board ranks players and always shows your row', async () => {
  await run(false)
  player = {userId: 't2_bob', username: 'bob'}
  await run(true)
  player = {userId: 't2_ada', username: 'ada'}
  const half = Math.floor((300 * difficultyOf(utcDay()).percent + 50) / 100)
  const board = await get<Board>(Endpoint.Board)
  assert.deepEqual(
    board.today.map(row => [row.rank, row.name, row.value, row.you]),
    [
      [1, 'bob', 5 * half, false],
      [2, 'ada', 4 * half, true],
    ],
  )
  assert.deepEqual(board.youToday, {
    rank: 2,
    name: 'You',
    value: 4 * half,
    you: true,
  })
  assert.equal(board.streaks.length, 2)
})

test('a run for another day is not counted', async () => {
  const rsp = await fetch(`${serverURL}/${Endpoint.Run}`, {
    body: JSON.stringify({day: utcDay() - 1, results: []}),
    method: 'POST',
  })
  assert.equal(((await rsp.json()) as RunRsp).counted, false)
})

test('wrong method', async () => {
  const rsp = await fetch(`${serverURL}/${Endpoint.Run}`)
  assert.equal(rsp.status, 404)
  assert.deepEqual<ErrorRsp>(await rsp.json(), {
    error: 'not found',
    status: 404,
  })
})

test('the daily post is titled with its boot number and date', () => {
  assert.match(
    postTitle(20793, 20793 - 20792),
    /^Daily Boot #1 · Sun, Dec 6 · Glitch broke \S/,
  )
  assert.match(
    postTitle(20794, 20794 - 20792),
    /^Daily Boot #2 · Mon, Dec 7 · Glitch broke \S/,
  )
})

test("an old post shows its own day as ended and points to today's post", async () => {
  strings.set(`day:${utcDay()}:post`, 't3_today')
  player = {...player, postData: {day: utcDay() - 1}}
  const today = await get<Today>(Endpoint.Today)
  assert.equal(today.day, utcDay() - 1)
  assert.equal(today.postState, 'ended')
  assert.equal(today.todayPost, 't3_today')
})

test('the score comment reads like the spec', () => {
  assert.equal(
    scoreLine('ada', 12, [480, 410, 0, 455, 495], 1840, 4),
    'u/ada · Daily Boot #12 · 1,840 · ✓✓✗✓✓ · streak 4',
  )
  assert.equal(
    scoreLine(undefined, 3, [480, 0, 0, 0, 0], 480, 0),
    'Daily Boot #3 · 480 · ✓✗✗✗✗',
  )
})

test('a posted score names the player first and is posted as the player', async () => {
  await run(false)
  await post(Endpoint.Comment, {})
  const score = comments.find(comment => comment.runAs === 'USER')
  assert.match(
    score?.text ?? '',
    /^u\/ada · Daily Boot #1 · [\d,]+ · [✓✗]{5} · streak 1$/,
  )
})

test('a score is commented once, after a counted run, as a reply to the pinned prompt', async () => {
  const comment = async (): Promise<boolean> =>
    (
      (await (
        await fetch(`${serverURL}/${Endpoint.Comment}`, {method: 'POST'})
      ).json()) as {posted: boolean}
    ).posted
  assert.equal(await comment(), false)
  await run(false)
  assert.equal(await comment(), true)
  assert.equal(await comment(), false)
  assert.deepEqual(
    comments.map(({id, runAs}) => [id, runAs]),
    [
      ['t3_123', 'APP'],
      ['t1_1', 'USER'],
    ],
  )
  assert.equal((await get<Today>(Endpoint.Today)).you.commented, true)
})

test('a logged-out visitor is a fresh guest whose run and planted bug are not kept', async () => {
  player = {}
  const before = await get<Today>(Endpoint.Today)
  assert.equal(before.you.guest, true)
  assert.equal(before.you.fresh, true)
  assert.deepEqual(before.you.cards, [])
  const result = await run(true, 1)
  assert.equal(result.counted, false)
  assert.equal(result.rank, null)
  assert.deepEqual(result.cards, [])
  assert.equal(result.players, 0)
  assert.equal(
    (
      await post<{planted: boolean}>(Endpoint.Plant, {
        plant: {program: 0, chip: 0, piece: 0},
      })
    ).planted,
    false,
  )
  player = {userId: 't2_ada', username: 'ada'}
  assert.equal((await get<Today>(Endpoint.Today)).you.guest, false)
})

test('the games a player has met are kept across runs, and junk names are ignored', async () => {
  assert.deepEqual((await get<Today>(Endpoint.Today)).you.met, [])
  await post(Endpoint.Run, {
    day: utcDay(),
    results: [],
    games: ['Sweep', 'LoopCount', 42, 'not a game'],
  })
  await post(Endpoint.Run, {
    day: utcDay(),
    results: [],
    games: ['Sweep', 'Defrag'],
  })
  assert.deepEqual((await get<Today>(Endpoint.Today)).you.met.sort(), [
    'Defrag',
    'LoopCount',
    'Sweep',
  ])
  player = {}
  await post(Endpoint.Run, {day: utcDay(), results: [], games: ['Firewall']})
  assert.deepEqual((await get<Today>(Endpoint.Today)).you.met, [])
})

test('mute is saved per player, only as a true or false, and guests stay unmuted', async () => {
  assert.equal((await get<Today>(Endpoint.Today)).you.muted, false)
  await post(Endpoint.Mute, {muted: true})
  assert.equal((await get<Today>(Endpoint.Today)).you.muted, true)
  await post(Endpoint.Mute, {muted: 'yes'})
  assert.equal((await get<Today>(Endpoint.Today)).you.muted, true)
  await post(Endpoint.Mute, {muted: false})
  assert.equal((await get<Today>(Endpoint.Today)).you.muted, false)
  player = {}
  await post(Endpoint.Mute, {muted: true})
  assert.equal((await get<Today>(Endpoint.Today)).you.muted, false)
})

test('an upgrade purges the test data: test game, test breaks, test plants and a test bonus with its votes', async () => {
  const day = utcDay()
  strings.set('test:game', '3')
  strings.set(`day:${day}:test-break`, '1')
  strings.set(`day:${day}:bonus`, 'test:0')
  strings.set(`day:${day}:bug-candidates`, JSON.stringify(['test:1', 'test:2']))
  await redis.hSet('bugs:plants', {
    'test:0': '{}',
    'test:1': '{}',
    [`${day - 1}:t2_ada`]: '{}',
  })
  await redis.hSet('bugs:ran', {'test:0': `${day}`})
  await post(Endpoint.OnAppUpgrade, {})
  assert.equal(strings.get('test:game'), undefined)
  assert.equal(strings.get(`day:${day}:test-break`), undefined)
  assert.equal(strings.get(`day:${day}:bonus`), undefined)
  assert.equal(strings.get(`day:${day}:bug-candidates`), undefined)
  assert.deepEqual(Object.keys(await redis.hGetAll('bugs:plants')), [
    `${day - 1}:t2_ada`,
  ])
  assert.deepEqual(await redis.hGetAll('bugs:ran'), {})
})

test('an upgrade writes the privacy page from the code, with no logs section and no semicolons or em dashes', async () => {
  wiki.set('privacy', 'old text with a Logs section')
  await post(Endpoint.OnAppUpgrade, {})
  assert.equal(wiki.get('privacy'), PRIVACY)
  assert.ok(!PRIVACY.includes('Logs'))
  assert.ok(!/[;—]/.test(PRIVACY))
})

test('a score comment that Reddit rejects can be tried again the same day', async () => {
  await run(false)
  failNextUserComment = true
  const failed = await fetch(`${serverURL}/${Endpoint.Comment}`, {
    method: 'POST',
  })
  assert.equal(failed.status, 500)
  assert.equal((await get<Today>(Endpoint.Today)).you.commented, false)
  assert.equal(
    (await post<{posted: boolean}>(Endpoint.Comment, {})).posted,
    true,
  )
  assert.equal(comments.filter(comment => comment.runAs === 'USER').length, 1)
  assert.equal((await get<Today>(Endpoint.Today)).you.commented, true)
})

test('wins in the broken district fill the shared meter, and the app says thanks once at 100%', async () => {
  const broken = breaksOf(utcDay()).map(({district}) =>
    districtOrder.indexOf(district),
  )
  const first = await run(true)
  assert.equal(first.repair.wins, broken.length)
  assert.equal(
    first.added,
    Math.round((broken.length * 100) / first.repair.goal),
  )
  strings.set(`day:${utcDay()}:prompt:t3_123`, 't1_prompt')
  hashes
    .get(`day:${utcDay()}:repair`)
    ?.set('wins', `${REPAIR_GOAL * broken.length - 1}`)
  player = {userId: 't2_bob', username: 'bob', postId: 't3_123'}
  const last = await run(true)
  assert.equal(last.repair.percent, 100)
  player = {userId: 't2_cy', username: 'cy', postId: 't3_123'}
  await run(true)
  assert.deepEqual(
    comments
      .filter(comment => comment.id === 't1_prompt')
      .map(comment => comment.text),
    [fixedLine(breaksOf(utcDay()), 2)],
  )
})

test('boots count from the first daily post, which is always #1', async () => {
  assert.equal(await bootNumber(20800), 1)
  await markFirstDay(20800)
  await markFirstDay(20801)
  assert.equal(await bootNumber(20800), 1)
  assert.equal(await bootNumber(20802), 3)
})

test("a counted run collects today's card once; practice and bad numbers collect nothing", async () => {
  const boot = await bootNumber(utcDay())
  const first = await run(false, 8)
  assert.deepEqual([first.cards, first.newCard], [[{number: 8, boot}], true])
  const practice = await run(true, 9)
  assert.deepEqual(
    [practice.cards, practice.newCard],
    [[{number: 8, boot}], false],
  )
  player = {userId: 't2_bob', username: 'bob'}
  const bad = await run(true, 99)
  assert.deepEqual([bad.cards, bad.newCard], [[], false])
  player = {userId: 't2_ada', username: 'ada'}
  assert.deepEqual((await get<Today>(Endpoint.Today)).you.cards, [
    {number: 8, boot},
  ])
})

test('a card remembers the boot it was learned on, and cards from before that show no boot', async () => {
  await markFirstDay(utcDay() - 4)
  await redis.hSet('user:t2_ada:cards', {'3': '1'})
  await run(true, 12)
  assert.deepEqual((await get<Today>(Endpoint.Today)).you.cards, [
    {number: 3, boot: null},
    {number: 12, boot: 5},
  ])
})

test('a rank is always between 1 and the number of players, on every screen', async () => {
  const names = ['ada', 'bob', 'cy', 'dee', 'eve']
  const runs: RunRsp[] = []
  for (const [index, name] of names.entries()) {
    player = {userId: `t2_${name}`, username: name}
    runs.push(await run(index % 2 === 0))
  }
  player = {userId: 't2_ada', username: 'ada'}
  runs.push(await run(true))
  for (const rsp of runs) {
    assert.ok(
      rsp.rank !== null && rsp.rank >= 1 && rsp.rank <= rsp.players,
      `rank ${rsp.rank} of ${rsp.players}`,
    )
  }
  const today = await get<Today>(Endpoint.Today)
  assert.ok(today.you.rank !== null && today.you.rank <= today.players)
  const board = await get<Board>(Endpoint.Board)
  assert.ok(
    [...board.today, board.youToday].every(
      row => row === null || row.rank <= today.players,
    ),
  )
  player = {userId: 't2_new', username: 'new'}
  const newcomer = await get<Today>(Endpoint.Today)
  assert.equal(newcomer.you.rank, null)
  assert.equal(newcomer.players, names.length)
})

test('a bug is planted once a day, only when it fits the catalog, and is voted on from tomorrow', async () => {
  assert.equal(
    (
      await post<PlantRsp>(Endpoint.Plant, {
        plant: {program: 10, chip: 0, piece: 0},
      })
    ).planted,
    false,
  )
  assert.equal(
    (
      await post<PlantRsp>(Endpoint.Plant, {
        plant: {program: 1, chip: 2, piece: 3},
      })
    ).planted,
    false,
  )
  assert.equal(
    (
      await post<PlantRsp>(Endpoint.Plant, {
        plant: {program: 1.5, chip: 2, piece: 0},
      })
    ).planted,
    false,
  )
  assert.equal(
    (
      await post<PlantRsp>(Endpoint.Plant, {
        plant: {program: 1, chip: 2, piece: 0},
      })
    ).planted,
    true,
  )
  assert.equal(
    (
      await post<PlantRsp>(Endpoint.Plant, {
        plant: {program: 2, chip: 2, piece: 0},
      })
    ).planted,
    false,
  )
  const today = await get<Today>(Endpoint.Today)
  assert.equal(today.bugs.planted, true)
  assert.deepEqual(today.bugs.candidates, [])
  assert.equal(today.bonus, null)
})

test('three of the newest earlier bugs are up for a vote, one vote per player', async () => {
  const ids = [
    await plantedEarlier(3, 't2_old', 'old'),
    await plantedEarlier(1, 't2_bea', 'bea'),
    await plantedEarlier(1, 't2_cy', 'cy'),
    await plantedEarlier(2, 't2_dee', 'dee'),
  ]
  const today = await get<Today>(Endpoint.Today)
  assert.deepEqual(
    today.bugs.candidates.map(candidate => candidate.name),
    ['bea', 'cy', 'dee'],
  )
  assert.equal(
    (await post<VoteRsp>(Endpoint.Vote, {id: ids[0]})).bugs.voted,
    null,
  )
  const voted = await post<VoteRsp>(Endpoint.Vote, {id: ids[2]})
  assert.equal(voted.bugs.voted, ids[2])
  const again = await post<VoteRsp>(Endpoint.Vote, {id: ids[1]})
  assert.equal(again.bugs.voted, ids[2])
  assert.deepEqual(
    again.bugs.candidates.map(candidate => candidate.votes),
    [0, 1, 0],
  )
})

test("yesterday's most voted bug is today's bonus, credited and counted once per player", async () => {
  const yesterday = utcDay() - 1
  const winner = await plantedEarlier(2, 't2_bea', 'bea')
  const other = await plantedEarlier(2, 't2_cy', 'cy')
  await redis.set(
    `day:${yesterday}:bug-candidates`,
    JSON.stringify([other, winner]),
  )
  await redis.hSet(`day:${yesterday}:bug-votes`, {[winner]: '3', [other]: '1'})
  const today = await get<Today>(Endpoint.Today)
  assert.equal(today.bonus?.name, 'bea')
  assert.deepEqual(today.bonus?.plant, {program: 1, chip: 2, piece: 0})
  assert.equal(today.bonus?.done, false)
  assert.ok(!today.bugs.candidates.some(candidate => candidate.id === winner))
  const found = await post<FoundRsp>(Endpoint.Found, {won: true})
  assert.deepEqual(
    [found.bonus?.found, found.bonus?.played, found.bonus?.done],
    [1, 1, true],
  )
  const twice = await post<FoundRsp>(Endpoint.Found, {won: false})
  assert.deepEqual([twice.bonus?.found, twice.bonus?.played], [1, 1])
  player = {userId: 't2_cy', username: 'cy'}
  const missed = await post<FoundRsp>(Endpoint.Found, {won: false})
  assert.deepEqual([missed.bonus?.found, missed.bonus?.played], [1, 2])
})

test('with no votes yesterday there is no bonus', async () => {
  const yesterday = utcDay() - 1
  const id = await plantedEarlier(2, 't2_bea', 'bea')
  await redis.set(`day:${yesterday}:bug-candidates`, JSON.stringify([id]))
  assert.equal((await get<Today>(Endpoint.Today)).bonus, null)
  assert.equal((await post<FoundRsp>(Endpoint.Found, {won: true})).bonus, null)
})

test('Friday is Glitch Day: every district with a fair twist breaks and the title says so', () => {
  const friday = 20798
  assert.equal(new Date(friday * 86_400_000).getUTCDay(), 5)
  assert.deepEqual(
    breaksOf(friday).map(item => item.district),
    ['SiliconStreet', 'OsDiner', 'NetworkDocks', 'MemoryLane'],
  )
  assert.equal(postTitle(friday, 6), 'Daily Boot #6 · Glitch Day')
  assert.match(postTitle(friday - 1, 5), /· Glitch broke \S/)
  for (const day of [
    friday - 5,
    friday - 4,
    friday - 3,
    friday - 2,
    friday - 1,
    friday + 1,
  ])
    assert.ok(breaksOf(day).length <= 2)
})

test('Wednesday is District Day: five games from one district, rotating weekly, the same as the game', async () => {
  const wednesday = 20796
  assert.equal(new Date(wednesday * 86_400_000).getUTCDay(), 3)
  assert.deepEqual(
    [0, 1, 2, 3, 4].map(week => featuredOf(wednesday + week * 7)),
    ['SiliconStreet', 'OsDiner', 'NetworkDocks', 'MemoryLane', 'CodeLibrary'],
  )
  assert.equal(featuredOf(wednesday + 1), null)
  assert.deepEqual(districtsOf(wednesday), Array(5).fill('SiliconStreet'))
  assert.deepEqual(districtsOf(wednesday + 1), districtOrder)
  assert.deepEqual(
    breaksOf(wednesday).map(item => item.district),
    ['SiliconStreet'],
  )
  assert.deepEqual(breaksOf(wednesday + 28), [])
  assert.equal(
    postTitle(wednesday, 4),
    'Daily Boot #4 · Wed, Dec 9 · District Day: Silicon Street',
  )
  assert.equal((await repairOf(wednesday)).goal, REPAIR_GOAL * 5)
  assert.equal((await repairOf(wednesday - 1)).goal, REPAIR_GOAL)
})

test('the scheduler posts the day once and pins nothing, and the scheduler and an upgrade unpin every daily post and the always-today post', async () => {
  strings.set('live:post', 't3_live')
  strings.set(`day:${utcDay() - 1}:post`, 't3_yesterday')
  pinned.add('t3_live')
  pinned.add('t3_yesterday')
  await post(Endpoint.DailyPostTask, {})
  await post(Endpoint.DailyPostTask, {})
  assert.equal(posts.length, 1)
  assert.equal(posts[0]?.stickied, undefined)
  assert.equal(strings.get(`day:${utcDay()}:post`), 't3_post1')
  assert.deepEqual([...pinned], [])
  pinned.add('t3_post1')
  pinned.add('t3_live')
  await post(Endpoint.OnAppUpgrade, {})
  await post(Endpoint.OnAppUpgrade, {})
  assert.deepEqual([...pinned], [])
})

test('an upgrade removes the retired always-today post once, as a mod action', async () => {
  await post(Endpoint.OnAppUpgrade, {})
  assert.deepEqual([...removedPosts], [])
  strings.set('live:post', 't3_live')
  await post(Endpoint.OnAppUpgrade, {})
  await post(Endpoint.OnAppUpgrade, {})
  assert.deepEqual([...removedPosts], ['t3_live'])
})

test("the new day's pinned prompt names yesterday's top player, and stays plain when nobody played", async () => {
  await post(Endpoint.DailyPostTask, {})
  assert.equal(comments[0]?.text, 'Post your Daily Boot score here.')
  comments.length = 0
  strings.clear()
  posts.length = 0
  await markFirstDay(utcDay() - 1)
  await redis.hSet('names', {t2_ada: 'ada', t2_bob: 'bob'})
  await redis.zAdd(
    `day:${utcDay() - 1}:scores`,
    {member: 't2_ada', score: 1840},
    {member: 't2_bob', score: 900},
  )
  await post(Endpoint.DailyPostTask, {})
  assert.equal(
    comments[0]?.text,
    "Yesterday's top player: u/ada with 1,840 on Daily Boot #1.\n\nPost your Daily Boot score here.",
  )
  assert.equal(comments[0]?.runAs, 'APP')
})

test('the retired always-today post says it moved, points to today, and never counts a run or a comment', async () => {
  strings.set(`day:${utcDay()}:post`, 't3_today')
  player = {...player, postId: 't3_live', postData: {live: true}}
  const today = await get<Today>(Endpoint.Today)
  assert.equal(today.postState, 'moved')
  assert.equal(today.todayPost, 't3_today')
  assert.equal(today.bonus, null)
  assert.equal((await run(true)).counted, false)
  assert.equal(
    (await post<{posted: boolean}>(Endpoint.Comment, {})).posted,
    false,
  )
  assert.ok([...sorted.values()].every(members => members.size === 0))
})

test("an ended post shows that day's own result, and a replay of it never changes any stored data", async () => {
  const yesterday = utcDay() - 1
  strings.set(`day:${utcDay()}:post`, 't3_today')
  await redis.hSet('names', {t2_ada: 'ada', t2_bob: 'bob'})
  await redis.zAdd(
    `day:${yesterday}:scores`,
    {member: 't2_ada', score: 1500},
    {member: 't2_bob', score: 1900},
  )
  await redis.hSet(`day:${yesterday}:wins`, {'0': '2'})
  await redis.hSet('user:t2_ada', {
    lastDay: `${utcDay()}`,
    streak: '3',
    best: '2000',
    lastScore: '2000',
    lastPoints: '400,400,400,400,400',
  })
  player = {...player, postId: 't3_old', postData: {day: yesterday}}
  const ended = await get<Today>(Endpoint.Today)
  assert.equal(ended.postState, 'ended')
  assert.equal(ended.you.played, true)
  assert.equal(ended.you.score, 1500)
  assert.equal(ended.you.rank, 2)
  assert.equal(ended.you.points, null)
  const snapshot = (): string =>
    JSON.stringify([
      [...strings],
      [...hashes].map(([key, value]) => [key, [...value]]),
      [...sorted].map(([key, value]) => [key, [...value]]),
      comments.length,
    ])
  const before = snapshot()
  const req: RunReq = {
    day: yesterday,
    card: 3,
    games: ['Sweep'],
    results: [0, 1, 2, 3, 4].map(() => ({
      won: true,
      millisLeft: gameMillis(yesterday, 0) / 2,
    })),
  }
  const replay = await post<RunRsp>(Endpoint.Run, req)
  await post<RunRsp>(Endpoint.Run, {...req, day: utcDay()})
  await post(Endpoint.Comment, {})
  assert.equal(snapshot(), before)
  assert.equal(replay.counted, false)
  assert.equal(replay.newCard, false)
  assert.equal(replay.added, 0)
  assert.equal(replay.rank, null)
  assert.ok(replay.score > 0)
})

test('the no-repeat schedule starts the day before the rule, runs through tomorrow, and leaves earlier days alone', async () => {
  assert.equal(scheduleOf(NO_REPEAT_FROM - 1), null)
  const day = NO_REPEAT_FROM + 3
  const schedule = scheduleOf(day)
  assert.equal(schedule?.from, NO_REPEAT_FROM - 1)
  assert.equal(schedule?.breaks.length, 6)
  assert.deepEqual(schedule?.breaks[4], breaksOf(day))
  assert.deepEqual(schedule?.breaks[5], breaksOf(day + 1))
  assert.deepEqual(
    (await get<Today>(Endpoint.Today)).schedule,
    scheduleOf(utcDay()),
  )
})
