import assert from 'node:assert/strict'
import { test } from 'node:test'
import { zuzuklappen } from './menueband.ts'

test('alles passt: nichts zuklappen', () => {
  assert.equal(zuzuklappen([100, 200, 150], 500, 76, false), 0)
})

test('klassisch: von rechts zuklappen, bis es passt', () => {
  // 100 + 200 + 76 = 376 passt in 400, 100+200+150 = 450 nicht
  assert.equal(zuzuklappen([100, 200, 150], 400, 76, false), 1)
  // 100 + 2·76 = 252
  assert.equal(zuzuklappen([100, 200, 150], 300, 76, false), 2)
})

test('vereinfacht: alle zugeklappten teilen sich einen Knopf', () => {
  assert.equal(zuzuklappen([100, 200, 150], 300, 40, true), 2)
  assert.equal(zuzuklappen([100, 200, 150], 345, 40, true), 1)
})

test('zu schmal für alles: alle zu', () => {
  assert.equal(zuzuklappen([100, 200], 10, 76, false), 2)
})
