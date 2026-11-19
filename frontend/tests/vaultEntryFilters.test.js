import assert from 'node:assert/strict'
import test from 'node:test'
import { filterVaultEntries } from '../src/features/vault/utils/vaultEntryFilters.js'

const entries = [
  { id: 'one', website: 'Example.com' },
  { id: 'two', website: 'Mail.test' },
]
const indicators = {
  one: { hasEmail: true },
  two: { hasEmail: false },
}

test('filters entry names case-insensitively without searching email content', () => {
  assert.deepEqual(filterVaultEntries(entries, indicators, 'EXAMPLE', 'all'), [entries[0]])
  assert.deepEqual(filterVaultEntries(entries, indicators, 'mail@example.com', 'all'), [])
})

test('filters entries by whether a saved email address exists', () => {
  assert.deepEqual(filterVaultEntries(entries, indicators, '', 'with-email'), [entries[0]])
  assert.deepEqual(filterVaultEntries(entries, indicators, '', 'without-email'), [entries[1]])
})
