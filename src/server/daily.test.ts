import assert from 'node:assert/strict'
import {test} from 'node:test'
import {gameMillis, gamePoints, MAX_SCORE, scoreRun} from './daily.ts'

test('game lengths follow the core tempo steps', () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4].map(gameMillis),
    [8000, 8000, 6400, 6400, 5333],
  )
})

test('a perfect run scores the maximum and fails score nothing', () => {
  const perfect = [0, 1, 2, 3, 4].map(index => ({
    won: true,
    millisLeft: gameMillis(index),
  }))
  assert.equal(scoreRun(perfect), MAX_SCORE)
  assert.equal(scoreRun(perfect.map(() => ({won: false, millisLeft: 9999}))), 0)
})

test('time left is clamped so a client cannot inflate the score', () => {
  assert.deepEqual(
    gamePoints([
      {won: true, millisLeft: 1_000_000},
      {won: true, millisLeft: -50},
    ]),
    [500, 100],
  )
  assert.equal(scoreRun([{won: true, millisLeft: 4000}]), 300)
})
