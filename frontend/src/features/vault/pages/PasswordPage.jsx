import { useCallback, useEffect, useState } from 'react'
import { Edit3, Eye, EyeOff, LoaderCircle, LockKeyhole, Plus, RefreshCw, Search, Trash2, TriangleAlert } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AuthApiError, getAuthErrorMessage } from '../../auth/api/authApi'
import { useAuth } from '../../../app/useAuth'
import { deleteVaultEntry, getVaultEntries, revealVaultEntry } from '../api/vaultApi'
import UpdateVaultPasswordDialog from '../components/UpdateVaultPasswordDialog'
import { useVaultToast } from '../components/useVaultToast'

const MAX_VAULT_ENTRIES = 10

const PasswordStrengthWarning = ({ entry, isOpen, onOpen, onBlur, placement }) => {
  const isDesktop = placement === 'desktop'
  const tooltipId = `password-strength-warning-${entry.id}-${placement}`

  return (
    <span
      className={`group relative ${isDesktop ? 'hidden shrink-0 sm:flex' : 'shrink-0 sm:hidden'}`}
      data-password-strength-warning
      data-entry-id={entry.id}
      onFocus={() => onOpen(entry.id)}
      onBlur={onBlur}
    >
      <button
        type="button"
        aria-label="Weak password. Use 8 or more characters, uppercase, a number, and a special character."
        aria-describedby={tooltipId}
        aria-expanded={isOpen}
        onClick={() => onOpen(entry.id)}
        className="inline-flex size-8 touch-manipulation items-center justify-center rounded-full text-amber-700 hover:bg-amber-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
      >
        <TriangleAlert size={17} aria-hidden="true" />
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className={`absolute ${
          isDesktop ? 'bottom-full right-0 mb-2' : 'right-0 top-full mt-2'
        } z-30 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-amber-200 bg-white p-3 text-xs leading-5 text-neutral-800 shadow-xl ${
          isOpen ? 'block' : 'hidden group-hover:block group-focus-within:block'
        }`}
      >
        Weak password. Use 8 or more characters, uppercase, a number, and a special character.
      </span>
    </span>
  )
}

const VaultEntrySkeleton = ({ item }) => {
  const hasEmail = item !== 1

  return (
    <div
      aria-hidden="true"
      className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5"
    >
      <div className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-3 sm:grid-cols-[2.5rem_minmax(0,1fr)_auto] sm:items-end sm:gap-x-4 sm:gap-y-0">
        <span className="flex size-10 shrink-0 animate-pulse rounded-xl border border-neutral-200 bg-neutral-50 sm:hidden" />
        <span className="hidden size-10 animate-pulse self-start rounded-xl border border-neutral-200 bg-neutral-50 sm:flex" />
        <div className="col-start-2 row-start-1 min-w-0 self-center space-y-2">
          <span className="block h-4 w-2/5 animate-pulse rounded bg-neutral-100" />
          {hasEmail && <span className="block h-5 w-3/5 animate-pulse rounded bg-neutral-100" />}
        </div>
        <div
          className={`col-span-2 row-start-2 flex h-10 min-w-0 items-center rounded-lg border border-neutral-100 bg-neutral-50 px-3 sm:col-span-1 sm:col-start-2 ${
            hasEmail ? 'sm:mt-4' : 'sm:mt-2'
          }`}
        >
          <span className={`h-3 animate-pulse rounded bg-neutral-100 ${hasEmail ? 'w-3/5' : 'w-2/5'}`} />
        </div>
        <div className="col-span-2 row-start-3 grid min-h-10 w-full grid-cols-3 gap-2 sm:col-span-1 sm:col-start-3 sm:row-start-2 sm:flex sm:w-auto sm:flex-nowrap sm:self-end">
          <span className="h-10 flex-1 animate-pulse rounded-lg bg-neutral-100 sm:w-24 sm:flex-none" />
          <span className="h-10 flex-1 animate-pulse rounded-lg bg-neutral-100 sm:w-20 sm:flex-none" />
          <span className="h-10 flex-1 animate-pulse rounded-lg bg-neutral-100 sm:size-10 sm:flex-none" />
        </div>
      </div>
    </div>
  )
}

const PasswordPage = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const { clearAuthenticatedUser } = useAuth()
  const { showToast } = useVaultToast()
  const [entries, setEntries] = useState([])
  const [vaultCount, setVaultCount] = useState(null)
  const [maxEntries, setMaxEntries] = useState(MAX_VAULT_ENTRIES)
  const [searchText, setSearchText] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [emailFilter, setEmailFilter] = useState('all')
  const [isSearching, setIsSearching] = useState(false)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [revealedPasswords, setRevealedPasswords] = useState({})
  const [visiblePasswords, setVisiblePasswords] = useState({})
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [revealingId, setRevealingId] = useState('')
  const [deletingId, setDeletingId] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState('')
  const [mobileDeleteEntry, setMobileDeleteEntry] = useState(null)
  const [editingEntry, setEditingEntry] = useState(null)
  const [strengthNoticeId, setStrengthNoticeId] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [showSecretAddLabel, setShowSecretAddLabel] = useState(false)
  const visibleEntries = entries.filter((entry) => {
    if (emailFilter === 'with') return Boolean(entry.email?.trim())
    if (emailFilter === 'without') return !entry.email?.trim()
    return true
  })

  useEffect(() => {
    const interval = window.setInterval(() => {
      setShowSecretAddLabel((current) => !current)
    }, 3500)

    return () => window.clearInterval(interval)
  }, [])

  const handleExpiredSession = useCallback((error) => {
    if (error instanceof AuthApiError && error.status === 401) {
      clearAuthenticatedUser()
      navigate('/login', { replace: true })
      return true
    }

    return false
  }, [clearAuthenticatedUser, navigate])

  useEffect(() => {
    let active = true

    const fetchEntries = async () => {
      try {
        const result = await getVaultEntries(searchTerm)
        if (active) {
          setErrorMessage('')
          setEntries(result.data)
          setVaultCount(result.vault?.currentCount ?? result.data.length)
          setMaxEntries(result.vault?.maxEntries ?? MAX_VAULT_ENTRIES)
        }
      } catch (error) {
        if (!active) return
        if (handleExpiredSession(error)) return
        const message = getAuthErrorMessage(
          error,
          'We could not load your vault. Please try again.',
          { 401: 'Your session has expired. Please log in again.' }
        )
        setErrorMessage(message)
        showToast(message, 'error')
      } finally {
        if (active) {
          setIsLoading(false)
          setIsSearching(false)
          setIsRefreshing(false)
        }
      }
    }

    fetchEntries()
    return () => {
      active = false
    }
  }, [handleExpiredSession, searchTerm, refreshVersion, showToast])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setSearchTerm(searchText.trim())
    }, 300)

    return () => window.clearTimeout(timeoutId)
  }, [searchText])

  useEffect(() => {
    if (location.state?.notice) {
      showToast(location.state.notice)
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.pathname, location.state, navigate, showToast])

  useEffect(() => {
    if (!strengthNoticeId) return undefined

    const closeOnOutsideClick = (event) => {
      const warning = event.target?.closest?.('[data-password-strength-warning]')
      if (warning?.getAttribute('data-entry-id') === strengthNoticeId) return
      setStrengthNoticeId('')
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setStrengthNoticeId('')
        document.activeElement?.blur?.()
      }
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [strengthNoticeId])

  const toggleReveal = async (entry) => {
    if (visiblePasswords[entry.id]) {
      setVisiblePasswords((visible) => ({ ...visible, [entry.id]: false }))
      return
    }

    if (revealedPasswords[entry.id] !== undefined) {
      setVisiblePasswords((visible) => ({ ...visible, [entry.id]: true }))
      return
    }

    setRevealingId(entry.id)
    setErrorMessage('')
    try {
      const result = await revealVaultEntry(entry.id)
      setRevealedPasswords((passwords) => ({
        ...passwords,
        [entry.id]: result.data.password,
      }))
      setVisiblePasswords((visible) => ({ ...visible, [entry.id]: true }))
    } catch (error) {
      if (handleExpiredSession(error)) return
      const message = getAuthErrorMessage(
        error,
        'We could not reveal this password. Please try again.',
        { 404: 'This password entry is no longer available.' }
      )
      setErrorMessage(message)
      showToast(message, 'error')
    } finally {
      setRevealingId('')
    }
  }

  const handleDelete = async (id) => {
    setDeletingId(id)
    setErrorMessage('')
    try {
      await deleteVaultEntry(id)
      setEntries((currentEntries) => currentEntries.filter((entry) => entry.id !== id))
      setStrengthNoticeId('')
      setVaultCount((count) => count === null ? count : Math.max(0, count - 1))
      setRevealedPasswords((passwords) => {
        if (!(id in passwords)) return passwords
        const next = { ...passwords }
        delete next[id]
        return next
      })
      setVisiblePasswords((visible) => {
        if (!(id in visible)) return visible
        const next = { ...visible }
        delete next[id]
        return next
      })
      setConfirmDeleteId('')
      setMobileDeleteEntry(null)
      showToast('Password removed from your vault.')
    } catch (error) {
      if (handleExpiredSession(error)) return
      const message = getAuthErrorMessage(
        error,
        'We could not delete this password. Please try again.',
        { 404: 'This password entry is no longer available.' }
      )
      setErrorMessage(message)
      showToast(message, 'error')
    } finally {
      setDeletingId('')
    }
  }

  const requestDeleteConfirmation = (entry) => {
    if (window.matchMedia('(max-width: 639px)').matches) {
      setMobileDeleteEntry(entry)
      return
    }

    setConfirmDeleteId(entry.id)
  }

  const handlePasswordUpdated = (updatedEntry) => {
    setEntries((currentEntries) => currentEntries.map((entry) =>
      entry.id === updatedEntry.id ? { ...entry, ...updatedEntry } : entry
    ))
    setRevealedPasswords((passwords) => {
      if (!(editingEntry.id in passwords)) return passwords
      const next = { ...passwords }
      delete next[editingEntry.id]
      return next
    })
    setVisiblePasswords((visible) => {
      if (!(editingEntry.id in visible)) return visible
      const next = { ...visible }
      delete next[editingEntry.id]
      return next
    })
    setStrengthNoticeId('')
    setEditingEntry(null)
    showToast('Saved password updated.')
  }

  return (
    <div className="mx-auto max-w-5xl">
      <header className="flex items-center justify-between gap-3 border-b border-neutral-200 pb-6 sm:items-end sm:pb-7">
        <div className="max-w-xl">
          <h1 className="font-space text-3xl font-semibold tracking-[-0.04em] text-neutral-950 sm:mt-1 sm:text-4xl">
            Your Vault
          </h1>
        </div>
        {vaultCount !== null && vaultCount >= maxEntries ? (
          <button
            type="button"
            disabled
            className="inline-flex min-h-11 shrink-0 cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-neutral-100 px-3 text-sm font-semibold text-neutral-500 sm:px-4 font-rope"
          >
            <Plus size={17} aria-hidden="true" />
            Vault full
          </button>
        ) : (
          <Link
            to="/passwords/create"
            aria-label="Add a password or secret"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-neutral-950 bg-neutral-950 px-3 text-sm font-semibold text-white transition hover:bg-neutral-700 sm:px-3 font-space"
          >
            <Plus size={17} aria-hidden="true" />
            <span className="sm:hidden">Add</span>
            <span className="hidden w-[8em] whitespace-nowrap sm:inline-block">
              <span
                key={showSecretAddLabel ? 'secret' : 'password'}
                className="vault-add-label inline-block"
              >
                {showSecretAddLabel ? 'Add a secret' : 'Add a password'}
              </span>
            </span>
          </Link>
        )}
      </header>

      {vaultCount !== null && vaultCount >= maxEntries && (
        <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-5 text-amber-900">
          Your vault is full ({vaultCount}/{maxEntries}). Delete a saved password before adding another.
        </p>
      )}

      <section aria-labelledby="saved-logins-heading" className="mt-6">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex min-w-0 flex-nowrap items-center gap-2 sm:gap-x-3">
            <h2
              id="saved-logins-heading"
              aria-label="Saved passwords or secrets"
              className="shrink-0 text-base font-semibold text-neutral-950 font-space sm:text-lg"
            >
              Saved{' '}
              <span aria-hidden="true" className="inline-block w-[5.5em] whitespace-nowrap">
                <span
                  key={showSecretAddLabel ? 'secrets' : 'passwords'}
                  className="vault-add-label inline-block"
                >
                  {showSecretAddLabel ? 'secrets' : 'passwords'}
                </span>
              </span>
            </h2>
            {!isLoading && (
              <span className="shrink-0 whitespace-nowrap rounded-full bg-neutral-100 px-2 py-1 text-[11px] font-bold text-neutral-600 font-jakarta sm:px-2.5 sm:text-xs">
                {searchTerm
                  ? `${visibleEntries.length} of ${vaultCount ?? entries.length} matches`
                  : emailFilter !== 'all'
                    ? `${visibleEntries.length} of ${vaultCount ?? entries.length} saved`
                    : `${vaultCount ?? entries.length}/${maxEntries} saved`}
              </span>
            )}
          </div>
          {vaultCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setIsRefreshing(true)
                setRefreshVersion((version) => version + 1)
              }}
              aria-label={isRefreshing ? 'Refreshing saved passwords' : 'Refresh saved passwords'}
              disabled={isRefreshing || isLoading}
              className="inline-flex min-h-9 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-neutral-200 bg-white px-2 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60 sm:px-3"
            >
              <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} aria-hidden="true" />
              <span className="hidden sm:inline">{isRefreshing ? 'Refreshing…' : 'Refresh list'}</span>
            </button>
          )}
        </div>

        {errorMessage && (
          <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-5 text-red-800">
            {errorMessage}
          </p>
        )}

        {vaultCount > 0 ? (
          <>
            <label className="mt-4 flex min-h-11 items-center gap-3 rounded-xl border border-neutral-200 bg-white px-3.5 focus-within:border-neutral-400">
              <Search size={17} className="shrink-0 text-neutral-400" aria-hidden="true" />
              <input
                type="search"
                value={searchText}
                onChange={(event) => {
                  const nextSearch = event.target.value
                  if (nextSearch.trim() === searchTerm) setIsSearching(false)
                  else setIsSearching(true)
                  setSearchText(nextSearch)
                }}
                maxLength={100}
                placeholder="Search website or email"
                aria-label="Search saved passwords by website or email"
                className="min-w-0 flex-1 bg-transparent py-2 text-sm text-neutral-900 outline-none placeholder:text-neutral-400"
              />
              {isSearching && <LoaderCircle size={16} className="animate-spin text-neutral-400" aria-label="Searching" />}
            </label>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter passwords by email">
              {[
                { value: 'all', label: 'All' },
                { value: 'with', label: 'With email' },
                { value: 'without', label: 'Without email' },
              ].map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={emailFilter === value}
                  onClick={() => setEmailFilter(value)}
                  className={`min-h-9 rounded-lg border px-3 text-xs font-semibold font-rope transition ${
                    emailFilter === value
                      ? 'border-neutral-950 bg-neutral-950 text-white hover:bg-neutral-700'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        ) : isLoading ? (
          <div className="mt-4" aria-hidden="true">
            <div className="flex min-h-11 items-center gap-3 rounded-xl border border-neutral-200 bg-white px-3.5">
              <span className="size-4 animate-pulse rounded bg-neutral-100" />
              <span className="h-4 w-40 animate-pulse rounded bg-neutral-100" />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="h-9 w-12 animate-pulse rounded-lg border border-neutral-200 bg-neutral-100" />
              <span className="h-9 w-20 animate-pulse rounded-lg border border-neutral-200 bg-neutral-100" />
              <span className="h-9 w-24 animate-pulse rounded-lg border border-neutral-200 bg-neutral-100" />
            </div>
          </div>
        ) : null}

        {isLoading ? (
          <div className="mt-5 space-y-3" role="status" aria-label="Loading saved logins">
            <span className="sr-only">Loading your saved logins…</span>
            {[0, 1, 2].map((item) => (
              <VaultEntrySkeleton key={item} item={item} />
            ))}
          </div>
        ) : isSearching ? (
          <div className="mt-5 space-y-3" role="status" aria-label="Loading saved logins">
            <span className="sr-only">Loading saved logins</span>
            {[0, 1].map((item) => (
              <VaultEntrySkeleton key={item} item={item} />
            ))}
          </div>
        ) : visibleEntries.length === 0 && errorMessage ? (
          <div className="mt-5 flex min-h-64 flex-col items-center justify-center rounded-2xl border border-neutral-200 bg-white px-5 text-center">
            <p className="text-sm text-neutral-600">Your saved logins aren’t available right now.</p>
            <button
              type="button"
              onClick={() => {
                setIsRefreshing(true)
                setRefreshVersion((version) => version + 1)
              }}
              disabled={isRefreshing}
              className="mt-4 min-h-10 rounded-xl border border-neutral-300 px-4 text-sm font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-60"
            >
              {isRefreshing ? 'Trying again…' : 'Try again'}
            </button>
          </div>
        ) : visibleEntries.length === 0 && (searchTerm || emailFilter !== 'all') && vaultCount > 0 ? (
          <div className="mt-5 flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-white px-5 text-center font-space">
            <Search size={20} className="text-neutral-400" aria-hidden="true" />
            <h3 className="mt-3 text-base font-semibold text-neutral-950">
              {searchTerm
                ? 'No matching logins'
                : emailFilter === 'with'
                  ? 'No logins with email'
                  : 'No logins without email'}
            </h3>
            <p className="mt-2 text-sm leading-6 text-neutral-500 font-sans">
              {searchTerm
                ? 'Try a different website or email search.'
                : 'Try a different email filter to see more saved logins.'}
            </p>
            <button
              type="button"
              onClick={() => {
                const isClearingServerSearch = Boolean(searchTerm)
                setSearchText('')
                setSearchTerm('')
                setEmailFilter('all')
                setIsSearching(isClearingServerSearch)
              }}
              className="mt-4 min-h-10 rounded-xl border border-neutral-300 px-4 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
            >
              Clear filters
            </button>
          </div>
        ) : visibleEntries.length === 0 ? (
          <div className="font-space mt-5 flex min-h-72 flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-white px-5 py-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-neutral-100 text-neutral-600">
              <LockKeyhole size={21} aria-hidden="true" />
            </span>
            <h3 className="mt-4 text-base font-semibold text-neutral-950">Nothing saved yet</h3>
            <p className="mt-2 max-w-sm text-sm leading-6 text-neutral-500">
              Add your first credential. They’ll be here next time you need them.
            </p>
            <Link
              to="/passwords/create"
              className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl border border-neutral-300 px-4 text-sm font-semibold text-neutral-800 transition hover:bg-neutral-50"
            >
              <Plus size={16} aria-hidden="true" />
              Add your first password
            </Link>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {visibleEntries.map((entry) => (
              <article
                key={entry.id}
                className="rounded-2xl border border-neutral-200 bg-white p-4 transition-colors hover:border-neutral-300 sm:p-5"
              >
                <div className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-3 sm:grid-cols-[2.5rem_minmax(0,1fr)_auto] sm:items-end sm:gap-x-4 sm:gap-y-0">
                  <span className="relative flex size-10 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-neutral-50 text-neutral-600 sm:hidden">
                    <LockKeyhole size={17} aria-hidden="true" />
                  </span>
                  <span
                    className="vault-site-icon relative hidden size-10 shrink-0 items-center justify-center self-start rounded-xl border border-indigo-100 bg-linear-to-br from-indigo-50 via-white to-sky-100 text-lg font-semibold text-indigo-800 shadow-sm sm:flex"
                    aria-hidden="true"
                  >
                    {entry.website?.trim()?.charAt(0)?.toUpperCase() || '?'}
                    <span className="absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-full border border-white bg-neutral-900 text-white shadow-sm">
                      <LockKeyhole size={10} />
                    </span>
                  </span>
                  <div className="col-start-2 row-start-1 min-w-0 self-center">
                    <div className="flex items-center gap-2">
                      <h3
                        title={entry.website}
                        className="line-clamp-2 min-w-0 flex-1 wrap-break-word font-space text-md font-semibold leading-5 text-neutral-950 sm:text-base"
                      >
                        {entry.website}
                      </h3>
                      {entry.passwordStrength === 'weak' && (
                        <PasswordStrengthWarning
                          entry={entry}
                          placement="mobile"
                          isOpen={strengthNoticeId === entry.id}
                          onOpen={setStrengthNoticeId}
                          onBlur={(event) => {
                            if (!event.currentTarget.contains(event.relatedTarget)) {
                              setStrengthNoticeId((current) => current === entry.id ? '' : current)
                            }
                          }}
                        />
                      )}
                    </div>
                    {entry.email && (
                      <p
                        title={entry.email}
                        className="mt-1 h-5 truncate text-sm font-medium leading-5 text-neutral-600 font-rope"
                      >
                        {entry.email}
                      </p>
                    )}
                  </div>
                  <div
                    key={visiblePasswords[entry.id] ? 'revealed' : 'hidden'}
                    className={`vault-password-reveal relative col-span-2 row-start-2 flex h-10 min-w-0 items-center justify-between gap-2 rounded-lg border border-neutral-100 bg-neutral-50 px-3 sm:col-span-1 sm:col-start-2 ${
                      entry.email ? 'sm:mt-4' : 'sm:mt-2'
                    }`}
                  >
                    <p
                      aria-live="polite"
                      className="max-h-6 min-w-0 flex-1 overflow-y-auto break-all font-jakarta font-medium text-sm leading-6 text-neutral-700"
                    >
                      {visiblePasswords[entry.id]
                        ? revealedPasswords[entry.id]
                        : '•'.repeat(Number.isInteger(entry.passwordLength) ? entry.passwordLength : 0)}
                    </p>
                    {entry.passwordStrength === 'weak' && (
                      <PasswordStrengthWarning
                        entry={entry}
                        placement="desktop"
                        isOpen={strengthNoticeId === entry.id}
                        onOpen={setStrengthNoticeId}
                        onBlur={(event) => {
                          if (!event.currentTarget.contains(event.relatedTarget)) {
                            setStrengthNoticeId((current) => current === entry.id ? '' : current)
                          }
                        }}
                      />
                    )}
                  </div>
                  <div className="col-span-2 row-start-3 grid min-h-10 w-full grid-cols-3 gap-2 sm:col-span-1 sm:col-start-3 sm:row-start-2 sm:flex sm:w-auto sm:flex-nowrap sm:self-end">
                    <button
                      type="button"
                      onClick={() => setEditingEntry(entry)}
                      aria-label={`Update password for ${entry.website}`}
                      className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg border border-neutral-950 bg-neutral-950 px-0 text-xs font-semibold text-white transition hover:bg-neutral-700 sm:min-h-10 sm:w-auto sm:border-neutral-200 sm:bg-transparent sm:px-3 sm:text-neutral-700 sm:hover:bg-neutral-50"
                    >
                      <Edit3 size={15} aria-hidden="true" />
                      <span className="hidden min-[420px]:inline sm:inline font-rope">Update</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleReveal(entry)}
                      disabled={revealingId === entry.id}
                      aria-label={
                        revealingId === entry.id
                          ? `Revealing password for ${entry.website}`
                          : visiblePasswords[entry.id]
                            ? `Hide password for ${entry.website}`
                            : `Reveal password for ${entry.website}`
                      }
                      className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg border border-neutral-950 bg-neutral-950 px-0 text-xs font-semibold text-white transition hover:bg-neutral-700 disabled:cursor-wait disabled:opacity-60 font-rope sm:min-h-10 sm:w-auto sm:border-neutral-200 sm:bg-transparent sm:px-3 sm:text-neutral-700 sm:hover:bg-neutral-50"
                    >
                      {revealingId === entry.id
                        ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />
                        : visiblePasswords[entry.id]
                          ? <EyeOff size={15} aria-hidden="true" />
                          : <Eye size={15} aria-hidden="true" />}
                      <span className="hidden min-[420px]:inline sm:inline">
                        {revealingId === entry.id
                          ? 'Revealing…'
                          : visiblePasswords[entry.id]
                            ? 'Hide'
                            : 'Show'}
                      </span>
                    </button>
                    {confirmDeleteId === entry.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDelete(entry.id)}
                          disabled={deletingId === entry.id}
                          className="min-h-10 rounded-lg bg-red-700 px-3 text-xs font-semibold text-white transition hover:bg-red-800 disabled:opacity-60"
                        >
                          {deletingId === entry.id ? 'Removing…' : 'Confirm removal'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId('')}
                          className="min-h-10 rounded-lg border border-neutral-200 px-3 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                        >
                          Keep it
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => requestDeleteConfirmation(entry)}
                        aria-label={`Remove ${entry.website} from your vault`}
                        title="Remove from vault"
                        className="flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg border border-neutral-950 bg-neutral-950 text-xs font-semibold text-white transition hover:bg-neutral-700 font-rope sm:size-10 sm:border-neutral-200 sm:bg-transparent sm:text-neutral-500 sm:hover:border-red-200 sm:hover:bg-red-100 sm:hover:text-red-700"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        <span className="hidden min-[420px]:inline sm:hidden font-rope">Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      {editingEntry && (
        <UpdateVaultPasswordDialog
          entry={editingEntry}
          onClose={() => setEditingEntry(null)}
          onUpdated={handlePasswordUpdated}
        />
      )}
      {mobileDeleteEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/50 p-4 sm:hidden font-rope font-bold">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-vault-entry-title"
            className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-5 shadow-xl"
          >
            <h2 id="delete-vault-entry-title" className="text-lg font-semibold text-neutral-950">
              Delete this saved sign-in?
            </h2>
            <p className="mt-2 text-sm leading-6 text-neutral-600 font-sans font-medium">
              This will permanently remove <span className="font-bold font-jakarta">
                {mobileDeleteEntry.website}
              </span> from your vault.
            </p>
            <div className="mt-5 flex flex-col-reverse gap-3">
              <button
                type="button"
                onClick={() => setMobileDeleteEntry(null)}
                disabled={deletingId === mobileDeleteEntry.id}
                className="min-h-11 rounded-xl border border-neutral-300 px-4 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(mobileDeleteEntry.id)}
                disabled={deletingId === mobileDeleteEntry.id}
                className="min-h-11 rounded-xl bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
              >
                {deletingId === mobileDeleteEntry.id ? 'Removing…' : 'Delete sign-in'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

export default PasswordPage
