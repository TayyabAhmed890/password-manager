const DATABASE_NAME = 'keynest-vault-device-keys'
const STORE_NAME = 'vault-keys'
const DATABASE_VERSION = 1

const isUsableVaultKey = (key) =>
  key?.type === 'secret' &&
  key.extractable === false &&
  key.algorithm?.name === 'AES-GCM' &&
  key.usages?.includes('decrypt') &&
  key.usages?.includes('encrypt')

const openDatabase = () => new Promise((resolve, reject) => {
  if (!globalThis.indexedDB) {
    reject(new Error('This browser does not support trusted-device vault storage.'))
    return
  }

  let settled = false
  const request = globalThis.indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
  request.onupgradeneeded = () => {
    const database = request.result
    if (!database.objectStoreNames.contains(STORE_NAME)) {
      database.createObjectStore(STORE_NAME, { keyPath: 'userId' })
    }
  }
  request.onsuccess = () => {
    if (settled) {
      request.result.close()
      return
    }
    settled = true
    request.result.onversionchange = () => request.result.close()
    resolve(request.result)
  }
  request.onerror = () => {
    if (settled) return
    settled = true
    reject(new Error('Could not open trusted-device vault storage.'))
  }
  request.onblocked = () => {
    if (settled) return
    settled = true
    reject(new Error('Trusted-device vault storage is blocked by another tab.'))
  }
})

const runTransaction = async (mode, runRequest) => {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode)
    const store = transaction.objectStore(STORE_NAME)
    let request

    try {
      request = runRequest(store)
    } catch (error) {
      database.close()
      reject(error)
      return
    }

    transaction.oncomplete = () => {
      database.close()
      resolve(request?.result)
    }
    transaction.onerror = () => {
      database.close()
      reject(new Error('Could not access trusted-device vault storage.'))
    }
    transaction.onabort = () => {
      database.close()
      reject(new Error('Trusted-device vault storage transaction was aborted.'))
    }
  })
}

export const getTrustedVaultKey = async (userId) => {
  const record = await runTransaction('readonly', (store) => store.get(userId))
  if (!record) return null
  if (isUsableVaultKey(record.key)) return record.key

  await runTransaction('readwrite', (store) => store.delete(userId))
  return null
}

export const storeTrustedVaultKey = async (userId, key) => {
  if (typeof userId !== 'string' || !userId || !isUsableVaultKey(key)) {
    throw new TypeError('A non-extractable vault key and valid account ID are required.')
  }

  await runTransaction('readwrite', (store) => store.put({ userId, key }))
}

export const removeTrustedVaultKey = async (userId) => {
  if (typeof userId !== 'string' || !userId) {
    throw new TypeError('A valid account ID is required.')
  }
  await runTransaction('readwrite', (store) => store.delete(userId))
}
