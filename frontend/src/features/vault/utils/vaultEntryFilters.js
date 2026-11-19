export const filterVaultEntries = (entries, indicators, searchTerm, emailFilter) => {
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase()

  return entries.filter((entry) => {
    if (!entry.website.toLocaleLowerCase().includes(normalizedSearch)) return false
    if (emailFilter === 'with-email') return indicators[entry.id]?.hasEmail === true
    if (emailFilter === 'without-email') return indicators[entry.id]?.hasEmail === false
    return true
  })
}
