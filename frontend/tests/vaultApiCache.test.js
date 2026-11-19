import assert from 'node:assert/strict'
import test from 'node:test'
import { getVaultEntries } from '../src/features/vault/api/vaultApi.js'

const response = (website) => ({
  ok: true,
  status: 200,
  headers: { get: () => null },
  json: async () => ({
    success: true,
    count: 1,
    limit: 10,
    data: [{
      id: 'entry-1',
      website,
      ciphertext: 'encrypted-payload',
      iv: 'encrypted-iv',
      cryptoVersion: 2,
      email: 'must-not-be-cached',
      password: 'must-not-be-cached',
    }],
  }),
})

test('vault list requests reach the backend and only approved entry fields are returned', async () => {
  const originalFetch = globalThis.fetch
  const requests = []
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options })
    return response(`entry-${requests.length}`)
  }

  try {
    const first = await getVaultEntries()
    first.data[0].website = 'locally-mutated'
    const next = await getVaultEntries()
    assert.equal(requests.length, 2)
    assert.equal(next.data[0].website, 'entry-2')
    assert.equal(next.data[0].password, undefined)
    assert.equal(next.data[0].email, undefined)
    assert.equal(next.data[0].ciphertext, 'encrypted-payload')
    assert.equal(requests.every(({ options }) => options.cache === 'no-store'), true)
  } finally {
    globalThis.fetch = originalFetch
  }
})
