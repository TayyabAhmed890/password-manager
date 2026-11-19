import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getTrustedVaultKey,
  storeTrustedVaultKey,
} from '../src/features/vault/crypto/vaultKeyStorage.js'

test('vault-key persistence fails closed when IndexedDB is unavailable', async () => {
  const previousIndexedDb = globalThis.indexedDB
  const previousLocalStorage = globalThis.localStorage
  let localStorageWrites = 0
  Object.defineProperty(globalThis, 'indexedDB', {
    configurable: true,
    value: undefined,
  })
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      setItem() {
        localStorageWrites += 1
      },
    },
  })

  try {
    const key = await globalThis.crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    )
    await assert.rejects(
      storeTrustedVaultKey('user-123', key),
      /does not support trusted-device vault storage/
    )
    await assert.rejects(
      getTrustedVaultKey('user-123'),
      /does not support trusted-device vault storage/
    )
    assert.equal(localStorageWrites, 0)
  } finally {
    Object.defineProperty(globalThis, 'indexedDB', {
      configurable: true,
      value: previousIndexedDb,
    })
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: previousLocalStorage,
    })
  }
})
