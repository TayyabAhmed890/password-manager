import assert from 'node:assert/strict'
import test from 'node:test'
import { createExpiringSecrets } from '../src/features/vault/utils/expiringSecrets.js'

const setup = (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let current = {}
  const secrets = createExpiringSecrets({ ttlMs: 30_000, onChange: (next) => { current = next } })
  return { secrets, read: () => current }
}

test('forgets a revealed secret after 30 seconds', (t) => {
  const { secrets, read } = setup(t)
  secrets.reveal('a', 'one')
  t.mock.timers.tick(29_999)
  assert.deepEqual(read(), { a: 'one' })
  t.mock.timers.tick(1)
  assert.deepEqual(read(), {})
})

test('each entry has its own countdown, restarted by revealing again', (t) => {
  const { secrets, read } = setup(t)
  secrets.reveal('a', 'one')
  t.mock.timers.tick(20_000)
  secrets.reveal('b', 'two')
  secrets.hide('a')
  secrets.reveal('a', 'one')
  t.mock.timers.tick(29_999)
  assert.deepEqual(read(), { a: 'one', b: 'two' })
  t.mock.timers.tick(1)
  assert.deepEqual(read(), {})
})

test('clear removes every secret', (t) => {
  const { secrets, read } = setup(t)
  secrets.reveal('a', 'one')
  secrets.clear()
  assert.deepEqual(read(), {})
})
