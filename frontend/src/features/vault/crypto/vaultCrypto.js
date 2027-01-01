
// Version of the wrapped-key record. It is also part of the wrappers' additional data.
const FORMAT_VERSION = 2
// Version of saved entries. v3 encrypts email and password separately, so the
// list can show emails without ever decrypting a password.
export const ENTRY_VERSION = 3
const KDF_NAME = 'PBKDF2-SHA-256'
const KDF_ITERATIONS = 600_000
const MIN_PASSPHRASE_LENGTH = 14
const MAX_PASSPHRASE_LENGTH = 128
const MAX_SECRET_LENGTH = 4096
const MAX_SECRET_BYTES = 8192
const MAX_EMAIL_LENGTH = 254
const KEY_CHECK_TEXT = 'keynest:v2:vault-key-check'

const getCrypto = () => {
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
    throw new Error('Secure browser cryptography is unavailable.')
  }
  return globalThis.crypto
}

const encodeBase64Url = (bytes) => {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

const decodeBase64Url = (value) => {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new TypeError('Invalid encoded vault data.')
  }

  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

const randomBytes = (length) => {
  const bytes = new Uint8Array(length)
  getCrypto().getRandomValues(bytes)
  return bytes
}

const createAdditionalData = (purpose, userId, entryId = '') =>
  new TextEncoder().encode(`keynest:v${FORMAT_VERSION}:${purpose}:${userId}:${entryId}`)

const validateIdentity = (userId) => {
  if (typeof userId !== 'string' || userId.length < 1 || userId.length > 128) {
    throw new TypeError('Invalid vault identity.')
  }
}

const deriveWrappingKey = async (passphrase, salt) => {
  if (
    typeof passphrase !== 'string' ||
    passphrase.length < MIN_PASSPHRASE_LENGTH ||
    passphrase.length > MAX_PASSPHRASE_LENGTH
  ) {
    throw new TypeError(`Vault passphrase must be ${MIN_PASSPHRASE_LENGTH}-${MAX_PASSPHRASE_LENGTH} characters.`)
  }

  const crypto = getCrypto()
  const passphraseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  )

  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: KDF_ITERATIONS },
    passphraseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

const wrapDek = async (dekBytes, wrappingKey, additionalData) => {
  const iv = randomBytes(12)
  const wrapped = await getCrypto().subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData, tagLength: 128 },
    wrappingKey,
    dekBytes
  )

  return { ciphertext: encodeBase64Url(new Uint8Array(wrapped)), iv: encodeBase64Url(iv) }
}

const decryptWrappedDekBytes = async (wrapper, wrappingKey, additionalData) => {
  if (!wrapper || typeof wrapper.ciphertext !== 'string' || typeof wrapper.iv !== 'string') {
    throw new TypeError('Vault key wrapper is invalid.')
  }

  const ciphertext = decodeBase64Url(wrapper.ciphertext)
  const iv = decodeBase64Url(wrapper.iv)
  if (ciphertext.length !== 48 || iv.length !== 12) {
    throw new TypeError('Vault key wrapper has an invalid size.')
  }

  const rawDek = new Uint8Array(await getCrypto().subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData, tagLength: 128 },
    wrappingKey,
    ciphertext
  ))
  if (rawDek.length !== 32) {
    rawDek.fill(0)
    throw new TypeError('Vault key has an invalid size.')
  }
  return rawDek
}

const unwrapDek = async (wrapper, wrappingKey, additionalData) => {
  const rawDek = await decryptWrappedDekBytes(wrapper, wrappingKey, additionalData)
  try {
    return await getCrypto().subtle.importKey(
      'raw',
      rawDek,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    )
  } finally {
    rawDek.fill(0)
  }
}

const validateVaultKeyRecord = (record) => {
  if (
    !record ||
    record.formatVersion !== FORMAT_VERSION ||
    record.kdf !== KDF_NAME ||
    record.kdfIterations !== KDF_ITERATIONS
  ) {
    throw new TypeError('This vault uses an unsupported encryption format.')
  }

  const salt = decodeBase64Url(record.salt)
  if (salt.length !== 16) throw new TypeError('Vault key salt has an invalid size.')
  return salt
}

export const validateVaultPassphrase = (passphrase) =>
  typeof passphrase === 'string' &&
  passphrase.length >= MIN_PASSPHRASE_LENGTH &&
  passphrase.length <= MAX_PASSPHRASE_LENGTH

export const createVaultSetup = async (userId, passphrase) => {
  validateIdentity(userId)
  const crypto = getCrypto()
  const dekBytes = randomBytes(32)
  const salt = randomBytes(16)
  const recoveryBytes = randomBytes(32)

  try {
    const passphraseKey = await deriveWrappingKey(passphrase, salt)
    const recoveryKey = await crypto.subtle.importKey(
      'raw',
      recoveryBytes,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    )
    const passphraseWrapper = await wrapDek(
      dekBytes,
      passphraseKey,
      createAdditionalData('passphrase-wrapper', userId)
    )
    const recoveryWrapper = await wrapDek(
      dekBytes,
      recoveryKey,
      createAdditionalData('recovery-wrapper', userId)
    )
    const dek = await crypto.subtle.importKey(
      'raw',
      dekBytes,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    )
    const keyCheckIv = randomBytes(12)
    const keyCheckPlaintext = new TextEncoder().encode(KEY_CHECK_TEXT)
    let keyCheckCiphertext
    let encodedKeyCheckIv
    try {
      keyCheckCiphertext = await crypto.subtle.encrypt(
        {
          name: 'AES-GCM',
          iv: keyCheckIv,
          additionalData: createAdditionalData('key-check', userId),
          tagLength: 128,
        },
        dek,
        keyCheckPlaintext
      )
      encodedKeyCheckIv = encodeBase64Url(keyCheckIv)
    } finally {
      keyCheckIv.fill(0)
      keyCheckPlaintext.fill(0)
    }

    return {
      dek,
      recoveryKey: encodeBase64Url(recoveryBytes),
      keyRecord: {
        formatVersion: FORMAT_VERSION,
        kdf: KDF_NAME,
        kdfIterations: KDF_ITERATIONS,
        salt: encodeBase64Url(salt),
        passphraseWrapper,
        recoveryWrapper,
        keyCheck: {
          ciphertext: encodeBase64Url(new Uint8Array(keyCheckCiphertext)),
          iv: encodedKeyCheckIv,
        },
      },
    }
  } finally {
    dekBytes.fill(0)
    recoveryBytes.fill(0)
    salt.fill(0)
  }
}

export const unlockVaultWithPassphrase = async (userId, record, passphrase) => {
  validateIdentity(userId)
  const salt = validateVaultKeyRecord(record)
  const wrappingKey = await deriveWrappingKey(passphrase, salt)
  return unwrapDek(
    record.passphraseWrapper,
    wrappingKey,
    createAdditionalData('passphrase-wrapper', userId)
  )
}

export const unlockVaultWithRecoveryKey = async (userId, record, recoveryKeyText) => {
  validateIdentity(userId)
  validateVaultKeyRecord(record)
  const recoveryBytes = decodeBase64Url(recoveryKeyText)
  if (recoveryBytes.length !== 32) throw new TypeError('Recovery key has an invalid size.')

  try {
    const recoveryKey = await getCrypto().subtle.importKey(
      'raw',
      recoveryBytes,
      { name: 'AES-GCM' },
      false,
      ['decrypt']
    )
    return await unwrapDek(
      record.recoveryWrapper,
      recoveryKey,
      createAdditionalData('recovery-wrapper', userId)
    )
  } finally {
    recoveryBytes.fill(0)
  }
}

export const resetVaultWithRecoveryKey = async (
  userId,
  record,
  recoveryKeyText,
  newPassphrase
) => {
  validateIdentity(userId)
  const oldSalt = validateVaultKeyRecord(record)
  oldSalt.fill(0)
  if (!validateVaultPassphrase(newPassphrase)) {
    throw new TypeError(`Vault passphrase must be ${MIN_PASSPHRASE_LENGTH}-${MAX_PASSPHRASE_LENGTH} characters.`)
  }

  const crypto = getCrypto()
  const recoveryBytes = decodeBase64Url(recoveryKeyText)
  let recoveryIv
  let recoveryCiphertext
  let newSalt
  let newRecoveryBytes
  let dekBytes
  try {
    if (recoveryBytes.length !== 32) {
      throw new TypeError('Vault recovery key has an invalid size.')
    }

    recoveryIv = decodeBase64Url(record.recoveryWrapper?.iv)
    recoveryCiphertext = decodeBase64Url(record.recoveryWrapper?.ciphertext)
    if (recoveryIv.length !== 12 || recoveryCiphertext.length !== 48) {
      throw new TypeError('Vault recovery wrapper has an invalid size.')
    }

    newSalt = randomBytes(16)
    newRecoveryBytes = randomBytes(32)
    const recoveryWrappingKey = await crypto.subtle.importKey(
      'raw',
      recoveryBytes,
      { name: 'AES-GCM' },
      false,
      ['decrypt']
    )
    dekBytes = await decryptWrappedDekBytes(
      record.recoveryWrapper,
      recoveryWrappingKey,
      createAdditionalData('recovery-wrapper', userId)
    )
    const passphraseWrappingKey = await deriveWrappingKey(newPassphrase, newSalt)
    const newRecoveryWrappingKey = await crypto.subtle.importKey(
      'raw',
      newRecoveryBytes,
      { name: 'AES-GCM' },
      false,
      ['encrypt']
    )
    const passphraseWrapper = await wrapDek(
      dekBytes,
      passphraseWrappingKey,
      createAdditionalData('passphrase-wrapper', userId)
    )
    const recoveryWrapper = await wrapDek(
      dekBytes,
      newRecoveryWrappingKey,
      createAdditionalData('recovery-wrapper', userId)
    )
    const dek = await crypto.subtle.importKey(
      'raw',
      dekBytes,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    )

    return {
      dek,
      recoveryKey: encodeBase64Url(newRecoveryBytes),
      keyRecord: {
        formatVersion: FORMAT_VERSION,
        kdf: KDF_NAME,
        kdfIterations: KDF_ITERATIONS,
        salt: encodeBase64Url(newSalt),
        passphraseWrapper,
        recoveryWrapper,
        keyCheck: record.keyCheck,
        keyVersion: record.keyVersion,
      },
    }
  } finally {
    recoveryBytes.fill(0)
    recoveryIv?.fill(0)
    recoveryCiphertext?.fill(0)
    newSalt?.fill(0)
    newRecoveryBytes?.fill(0)
    dekBytes?.fill(0)
  }
}

export const verifyVaultKey = async (userId, keyCheck, dek) => {
  validateIdentity(userId)
  if (!keyCheck || typeof keyCheck.ciphertext !== 'string') {
    throw new TypeError('Vault key check is invalid.')
  }

  const ciphertext = decodeBase64Url(keyCheck.ciphertext)
  const iv = decodeBase64Url(keyCheck.iv)
  if (iv.length !== 12 || ciphertext.length !== new TextEncoder().encode(KEY_CHECK_TEXT).length + 16) {
    throw new TypeError('Vault key check has an invalid size.')
  }

  const plaintext = new Uint8Array(await getCrypto().subtle.decrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: createAdditionalData('key-check', userId),
      tagLength: 128,
    },
    dek,
    ciphertext
  ))

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(plaintext) === KEY_CHECK_TEXT
  } finally {
    plaintext.fill(0)
  }
}

export const createVaultEntryId = () =>
  Array.from(randomBytes(12), (byte) => byte.toString(16).padStart(2, '0')).join('')

// Purpose, owner and entry ID are authenticated, so a ciphertext cannot be moved
// to another user, entry or field.
const createEntryData = (field, userId, entryId) =>
  new TextEncoder().encode(`keynest:v${ENTRY_VERSION}:entry-${field}:${userId}:${entryId}`)

const validateEntryId = (entryId) => {
  if (!/^[a-f\d]{24}$/i.test(entryId)) throw new TypeError('Invalid vault entry ID.')
}

const encryptText = async (text, additionalData, dek) => {
  const iv = randomBytes(12)
  const plaintext = new TextEncoder().encode(text)
  try {
    const encrypted = await getCrypto().subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData, tagLength: 128 },
      dek,
      plaintext
    )
    return { ciphertext: encodeBase64Url(new Uint8Array(encrypted)), iv: encodeBase64Url(iv) }
  } finally {
    plaintext.fill(0)
  }
}

const decryptText = async (ciphertextText, ivText, additionalData, dek) => {
  const ciphertext = decodeBase64Url(ciphertextText)
  const iv = decodeBase64Url(ivText)
  if (iv.length !== 12 || ciphertext.length < 17 || ciphertext.length > MAX_SECRET_BYTES * 2) {
    throw new TypeError('Vault entry has an invalid size.')
  }

  const plaintext = new Uint8Array(await getCrypto().subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData, tagLength: 128 },
    dek,
    ciphertext
  ))
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(plaintext)
  } finally {
    plaintext.fill(0)
  }
}

export const encryptVaultPassword = async (userId, entryId, password, dek) => {
  validateIdentity(userId)
  validateEntryId(entryId)
  if (
    typeof password !== 'string' ||
    password.length < 1 ||
    password.length > MAX_SECRET_LENGTH ||
    new TextEncoder().encode(password).length > MAX_SECRET_BYTES
  ) {
    throw new TypeError('Vault password is invalid.')
  }
  return encryptText(password, createEntryData('password', userId, entryId), dek)
}

// An empty email is stored as null. The server can therefore tell whether an
// entry has an email, but never what it is.
export const encryptVaultEmail = async (userId, entryId, email, dek) => {
  validateIdentity(userId)
  validateEntryId(entryId)
  if (typeof email !== 'string' || email.length > MAX_EMAIL_LENGTH || email.includes('\u0000')) {
    throw new TypeError('Vault email is invalid.')
  }
  if (!email.trim()) return { emailCiphertext: null, emailIv: null }

  const { ciphertext, iv } = await encryptText(email, createEntryData('email', userId, entryId), dek)
  return { emailCiphertext: ciphertext, emailIv: iv }
}

export const encryptVaultName = async (userId, entryId, name, dek) => {
  validateIdentity(userId)
  validateEntryId(entryId)
  if (typeof name !== 'string' || !name.trim() || name.length > 255) {
    throw new TypeError('Vault entry name is invalid.')
  }
  const { ciphertext, iv } = await encryptText(name, createEntryData('name', userId, entryId), dek)
  return { websiteCiphertext: ciphertext, websiteIv: iv }
}

export const encryptVaultEntry = async (userId, entryId, { name, email = '', password }, dek) => ({
  ...await encryptVaultName(userId, entryId, name, dek),
  ...await encryptVaultPassword(userId, entryId, password, dek),
  ...await encryptVaultEmail(userId, entryId, email, dek),
  cryptoVersion: ENTRY_VERSION,
})

const validateStoredEntry = (userId, entry) => {
  validateIdentity(userId)
  if (!entry || entry.cryptoVersion !== ENTRY_VERSION) {
    throw new TypeError('Vault entry format is invalid.')
  }
  validateEntryId(entry.id)
}

export const decryptVaultPassword = async (userId, entry, dek) => {
  validateStoredEntry(userId, entry)
  return decryptText(entry.ciphertext, entry.iv, createEntryData('password', userId, entry.id), dek)
}

export const decryptVaultName = async (userId, entry, dek) => {
  validateStoredEntry(userId, entry)
  // Entries saved before names were encrypted still carry a plain one.
  if (!entry.websiteCiphertext) return entry.website || ''
  return decryptText(
    entry.websiteCiphertext,
    entry.websiteIv,
    createEntryData('name', userId, entry.id),
    dek
  )
}

export const decryptVaultEmail = async (userId, entry, dek) => {
  validateStoredEntry(userId, entry)
  if (!entry.emailCiphertext) return ''
  return decryptText(
    entry.emailCiphertext,
    entry.emailIv,
    createEntryData('email', userId, entry.id),
    dek
  )
}
