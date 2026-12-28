import assert from 'node:assert/strict'
import test from 'node:test'
import {
  IDLE_LIMIT_MS,
  clearActivity,
  isIdleExpired,
  markActivity,
} from '../src/features/vault/utils/idleLock.js'

test('vault expires only after the full idle limit', () => {
  markActivity('u1', 1_000)
  assert.equal(isIdleExpired('u1', 1_000 + IDLE_LIMIT_MS - 1), false)
  assert.equal(isIdleExpired('u1', 1_000 + IDLE_LIMIT_MS), true)
})

test('a missing or cleared timestamp locks', () => {
  assert.equal(isIdleExpired('nobody'), true)
  markActivity('u2')
  clearActivity('u2')
  assert.equal(isIdleExpired('u2'), true)
})
