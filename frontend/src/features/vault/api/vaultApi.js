import { requestApi } from '../../auth/api/authApi.js'

const cloneVaultEntries = (result) => {
  if (!Array.isArray(result.data)) {
    throw new TypeError('Vault entries response is invalid.')
  }

  return {
    count: result.count,
    limit: result.limit,
    data: result.data.map((entry) => ({
      id: entry.id,
      website: entry.website,
      websiteCiphertext: entry.websiteCiphertext,
      websiteIv: entry.websiteIv,
      ciphertext: entry.ciphertext,
      iv: entry.iv,
      emailCiphertext: entry.emailCiphertext,
      emailIv: entry.emailIv,
      cryptoVersion: entry.cryptoVersion,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    })),
  }
}

export const getVaultKey = () => requestApi('/api/store/key')

export const createVaultKey = (record) =>
  requestApi('/api/store/key', { method: 'POST', payload: record })

export const updateVaultKey = (record) =>
  requestApi('/api/store/key', { method: 'PUT', payload: record })

export const getVaultEntries = async () => {
  const result = await requestApi('/api/store')
  return cloneVaultEntries(result)
}

export const createVaultEntry = (entry) =>
  requestApi('/api/store/create', { method: 'POST', payload: entry })

export const updateVaultEntry = (id, details) =>
  requestApi(`/api/store/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    payload: details,
  })

export const deleteVaultEntry = (id) =>
  requestApi(`/api/store/${encodeURIComponent(id)}`, { method: 'DELETE' })
