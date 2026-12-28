export const filterVaultEntries = (entries, searchTerm, emailFilter) => {
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase()

  return entries.filter((entry) => {
    if (!entry.website.toLocaleLowerCase().includes(normalizedSearch)) return false
    if (emailFilter === 'with-email') return Boolean(entry.emailCiphertext)
    if (emailFilter === 'without-email') return !entry.emailCiphertext
    return true
  })
}
