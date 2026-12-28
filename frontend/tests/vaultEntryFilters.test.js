import assert from 'node:assert/strict'
import test from 'node:test'
import { filterVaultEntries } from '../src/features/vault/utils/vaultEntryFilters.js'

const entries = [
  { id: 'one', website: 'Example.com', emailCiphertext: 'encrypted' },
  { id: 'two', website: 'Mail.test', emailCiphertext: null },
]

test('filters entry names case-insensitively without searching email content', () => {
  assert.deepEqual(filterVaultEntries(entries, 'EXAMPLE', 'all'), [entries[0]])
  assert.deepEqual(filterVaultEntries(entries, 'mail@example.com', 'all'), [])
})

test('filters entries by whether a saved email address exists', () => {
  assert.deepEqual(filterVaultEntries(entries, '', 'with-email'), [entries[0]])
  assert.deepEqual(filterVaultEntries(entries, '', 'without-email'), [entries[1]])
})
