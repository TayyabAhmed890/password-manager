import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createVaultEntryId,
  createVaultSetup,
  decryptVaultEmail,
  decryptVaultName,
  decryptVaultPassword,
  encryptVaultEntry,
  unlockVaultWithPassphrase,
  unlockVaultWithRecoveryKey,
  resetVaultWithRecoveryKey,
  verifyVaultKey,
} from '../src/features/vault/crypto/vaultCrypto.js'

const userId = 'user-123'
const passphrase = 'a-long-test-vault-passphrase'
const payload = { name: 'GitHub', email: 'user@example.com', password: 'secret value' }
const decryptAll = async (owner, entry, dek) => ({
  name: await decryptVaultName(owner, entry, dek),
  email: await decryptVaultEmail(owner, entry, dek),
  password: await decryptVaultPassword(owner, entry, dek),
})

test('vault entries encrypt/decrypt locally and bind ciphertext to the entry identity', async () => {
  const setup = await createVaultSetup(userId, passphrase)
  const id = createVaultEntryId()
  const encrypted = await encryptVaultEntry(userId, id, payload, setup.dek)

  assert.equal(encrypted.cryptoVersion, 3)
  assert.notEqual(encrypted.ciphertext, payload.password)
  assert.deepEqual(await decryptAll(userId, { id, ...encrypted }, setup.dek), payload)
  await assert.rejects(decryptAll('another-user', { id, ...encrypted }, setup.dek))
  await assert.rejects(decryptAll(userId, { ...encrypted, id: createVaultEntryId() }, setup.dek))
  await assert.rejects(decryptAll(userId, {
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
    await decryptAll(userId, { id, ...encrypted }, passphraseUnlockedKey),
    payload
  )
  assert.deepEqual(
    await decryptAll(userId, { id, ...encrypted }, recoveryUnlockedKey),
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
    encryptVaultEntry(userId, createVaultEntryId(), { name: 'GitHub', email: {}, password: 'secret' }, setup.dek)
  )
  await assert.rejects(
    unlockVaultWithPassphrase(userId, { ...setup.keyRecord, kdfIterations: 1 }, passphrase)
  )
})

test('email and password are separate ciphertexts that cannot be swapped', async () => {
  const setup = await createVaultSetup(userId, passphrase)
  const id = createVaultEntryId()
  const entry = { id, ...await encryptVaultEntry(userId, id, payload, setup.dek) }

  assert.notEqual(entry.iv, entry.emailIv)
  await assert.rejects(decryptVaultPassword(userId, {
    ...entry, ciphertext: entry.emailCiphertext, iv: entry.emailIv,
  }, setup.dek))
})

test('a blank email is stored as null', async () => {
  const setup = await createVaultSetup(userId, passphrase)
  const id = createVaultEntryId()
  const entry = { id, ...await encryptVaultEntry(userId, id, { name: 'GitHub', email: '   ', password: 'x' }, setup.dek) }

  assert.equal(entry.emailCiphertext, null)
  assert.equal(entry.emailIv, null)
  assert.equal(await decryptVaultEmail(userId, entry, setup.dek), '')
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
    await decryptAll(userId, { id: entryId, ...encrypted }, passphraseKey),
    payload
  )
  assert.deepEqual(
    await decryptAll(userId, { id: entryId, ...encrypted }, recoveryKey),
    payload
  )
})

test('the entry name is stored only as ciphertext', async () => {
  const setup = await createVaultSetup(userId, passphrase)
  const id = createVaultEntryId()
  const entry = { id, ...await encryptVaultEntry(userId, id, payload, setup.dek) }

  assert.equal('website' in entry, false)
  assert.equal(await decryptVaultName(userId, entry, setup.dek), 'GitHub')
  // Older entries with a plain name still show it.
  assert.equal(await decryptVaultName(userId, { id, cryptoVersion: 3, website: 'Old' }, setup.dek), 'Old')
  await assert.rejects(encryptVaultEntry(userId, id, { name: '  ', password: 'x' }, setup.dek))
})
