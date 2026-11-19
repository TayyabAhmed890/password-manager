import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createVaultEntryId,
  createVaultSetup,
  decryptVaultEntry,
  encryptVaultEntry,
  getVaultEntryIndicators,
  unlockVaultWithPassphrase,
  unlockVaultWithRecoveryKey,
  resetVaultWithRecoveryKey,
  verifyVaultKey,
} from '../src/features/vault/crypto/vaultCrypto.js'

const userId = 'user-123'
const passphrase = 'a-long-test-vault-passphrase'
const payload = { email: 'user@example.com', password: 'secret value' }

test('vault entries encrypt/decrypt locally and bind ciphertext to the entry identity', async () => {
  const setup = await createVaultSetup(userId, passphrase)
  const id = createVaultEntryId()
  const encrypted = await encryptVaultEntry(userId, id, payload, setup.dek)

  assert.equal(encrypted.cryptoVersion, 2)
  assert.notEqual(encrypted.ciphertext, payload.password)
  assert.deepEqual(await decryptVaultEntry(userId, { id, ...encrypted }, setup.dek), payload)
  await assert.rejects(decryptVaultEntry('another-user', { id, ...encrypted }, setup.dek))
  await assert.rejects(decryptVaultEntry(userId, { ...encrypted, id: createVaultEntryId() }, setup.dek))
  await assert.rejects(decryptVaultEntry(userId, {
    id,
    ...encrypted,
    ciphertext: `${encrypted.ciphertext[0] === 'A' ? 'B' : 'A'}${encrypted.ciphertext.slice(1)}`,
  }, setup.dek))
})

test('passphrase and recovery key independently unwrap the same non-extractable DEK', async () => {
  const setup = await createVaultSetup(userId, passphrase)
  assert.equal(setup.dek.extractable, false)

  const passphraseUnlockedKey = await unlockVaultWithPassphrase(userId, setup.keyRecord, passphrase)
  const recoveryUnlockedKey = await unlockVaultWithRecoveryKey(
    userId,
    setup.keyRecord,
    setup.recoveryKey
  )
  assert.equal(await verifyVaultKey(userId, setup.keyRecord.keyCheck, setup.dek), true)
  assert.equal(await verifyVaultKey(userId, setup.keyRecord.keyCheck, passphraseUnlockedKey), true)
  assert.equal(await verifyVaultKey(userId, setup.keyRecord.keyCheck, recoveryUnlockedKey), true)
  await assert.rejects(verifyVaultKey('another-user', setup.keyRecord.keyCheck, setup.dek))
  const id = createVaultEntryId()
  const encrypted = await encryptVaultEntry(userId, id, payload, setup.dek)

  assert.deepEqual(
    await decryptVaultEntry(userId, { id, ...encrypted }, passphraseUnlockedKey),
    payload
  )
  assert.deepEqual(
    await decryptVaultEntry(userId, { id, ...encrypted }, recoveryUnlockedKey),
    payload
  )
  await assert.rejects(unlockVaultWithPassphrase(userId, setup.keyRecord, 'wrong-passphrase'))
  await assert.rejects(
    unlockVaultWithRecoveryKey(userId, setup.keyRecord, 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')
  )
})

test('rejects invalid entry contents and unsupported key formats', async () => {
  const setup = await createVaultSetup(userId, passphrase)
  await assert.rejects(
    encryptVaultEntry(userId, createVaultEntryId(), { email: {}, password: 'secret' }, setup.dek)
  )
  await assert.rejects(
    unlockVaultWithPassphrase(userId, { ...setup.keyRecord, kdfIterations: 1 }, passphrase)
  )
})

test('entry indicators report Unicode-aware length and email presence without returning secrets', async () => {
  const setup = await createVaultSetup(userId, passphrase)
  const withEmailId = createVaultEntryId()
  const withoutEmailId = createVaultEntryId()
  const withEmailEntry = {
    id: withEmailId,
    ...await encryptVaultEntry(
      userId,
      withEmailId,
      { email: 'user@example.com', password: 'Pa$$w0rd🔐' },
      setup.dek
    ),
  }
  const withoutEmailEntry = {
    id: withoutEmailId,
    ...await encryptVaultEntry(
      userId,
      withoutEmailId,
      { email: '   ', password: 'short' },
      setup.dek
    ),
  }

  assert.deepEqual(
    await getVaultEntryIndicators(userId, withEmailEntry, setup.dek),
    { passwordLength: 9, hasEmail: true }
  )
  assert.deepEqual(
    await getVaultEntryIndicators(userId, withoutEmailEntry, setup.dek),
    { passwordLength: 5, hasEmail: false }
  )
})

test('recovery-key reset rotates both wrappers without changing encrypted entries', async () => {
  const setup = await createVaultSetup(userId, passphrase)
  const record = { ...setup.keyRecord, keyVersion: 1 }
  const entryId = createVaultEntryId()
  const encrypted = await encryptVaultEntry(userId, entryId, payload, setup.dek)
  const replacement = await resetVaultWithRecoveryKey(
    userId,
    record,
    setup.recoveryKey,
    'a-new-long-vault-passphrase'
  )

  assert.notEqual(replacement.recoveryKey, setup.recoveryKey)
  assert.equal(replacement.keyRecord.keyVersion, 1)
  await assert.rejects(unlockVaultWithPassphrase(userId, replacement.keyRecord, passphrase))
  await assert.rejects(
    unlockVaultWithRecoveryKey(userId, replacement.keyRecord, setup.recoveryKey)
  )

  const passphraseKey = await unlockVaultWithPassphrase(
    userId,
    replacement.keyRecord,
    'a-new-long-vault-passphrase'
  )
  const recoveryKey = await unlockVaultWithRecoveryKey(
    userId,
    replacement.keyRecord,
    replacement.recoveryKey
  )
  assert.deepEqual(
    await decryptVaultEntry(userId, { id: entryId, ...encrypted }, passphraseKey),
    payload
  )
  assert.deepEqual(
    await decryptVaultEntry(userId, { id: entryId, ...encrypted }, recoveryKey),
    payload
  )
})
