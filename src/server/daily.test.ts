import assert from 'node:assert/strict'
import {test} from 'node:test'
import {difficultyOf, FIRST_DAY} from './calendar.ts'
import {gameMillis, gamePoints, maxScore, scoreRun} from './daily.ts'

const sunday = FIRST_DAY
const monday = FIRST_DAY + 1
const tuesday = FIRST_DAY + 2

test('the week runs from a warm Monday to a brutal Sunday', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6].map(offset => difficultyOf(sunday + offset).name),
    ['Brutal', 'Warm boot', 'Normal', 'Normal', 'Hard', 'Hard', 'Harder'],
  )
})

test('game lengths follow the core tempo steps and never pass 2x', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4].map(index => gameMillis(monday, index)),
    [6400, 6400, 5333, 5333, 5333],
  )
  assert.deepEqual(
    [0, 1, 2, 3, 4].map(index => gameMillis(sunday, index)),
    [5333, 4571, 4571, 4000, 4000],
  )
})

test("a perfect run scores the day's maximum and fails score nothing", () => {
  for (const day of [monday, tuesday, sunday]) {
    const perfect = [0, 1, 2, 3, 4].map(index => ({
      won: true,
      millisLeft: gameMillis(day, index),
    }))
    assert.equal(scoreRun(day, perfect), maxScore(day))
    assert.equal(
      scoreRun(
        day,
        perfect.map(() => ({won: false, millisLeft: 9999})),
      ),
      0,
    )
  }
  assert.equal(maxScore(monday), 2500)
  assert.equal(maxScore(sunday), 3750)
})

test('time left is clamped so a client cannot inflate the score', () => {
  assert.deepEqual(
    gamePoints(monday, [
      {won: true, millisLeft: 1_000_000},
      {won: true, millisLeft: -50},
    ]),
    [500, 100],
  )
  assert.deepEqual(gamePoints(sunday, [{won: true, millisLeft: 0}]), [150])
})
