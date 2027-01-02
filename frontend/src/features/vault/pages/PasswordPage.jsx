import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Edit3, Eye, EyeOff, LoaderCircle, LockKeyhole, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AuthApiError, getAuthErrorMessage } from '../../auth/api/authApi'
import { useAuth } from '../../../app/useAuth'
import { deleteVaultEntry, getVaultEntries } from '../api/vaultApi'
import UpdateVaultPasswordDialog from '../components/UpdateVaultPasswordDialog'
import { useVaultToast } from '../components/useVaultToast'
import { decryptVaultEmail, decryptVaultName, decryptVaultPassword } from '../crypto/vaultCrypto'
import { createExpiringSecrets } from '../utils/expiringSecrets'
import { filterVaultEntries } from '../utils/vaultEntryFilters'
import { isWeakPassword } from '../utils/passwordStrength'
import { useVault } from '../components/useVault'

const MAX_VAULT_ENTRIES = 10
const REVEAL_DURATION_MS = 30_000
// Fixed length, so the mask gives no hint about the real password.
const PASSWORD_MASK = '•'.repeat(10)

// Owns its own timer so the rotating word does not re-render the whole list.
const RotatingLabel = ({ words }) => {
  const [showSecrets, setShowSecrets] = useState(false)

  useEffect(() => {
    const interval = window.setInterval(() => setShowSecrets((current) => !current), 3500)
    return () => window.clearInterval(interval)
  }, [])

  const word = words[showSecrets ? 1 : 0]
  return <span key={word} className="vault-add-label inline-block">{word}</span>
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
          className={`col-span-2 row-start-2 flex h-10 min-w-0 items-center rounded-lg border border-neutral-100 bg-neutral-50 px-3 sm:col-span-1 sm:col-start-2 ${hasEmail ? 'sm:mt-4' : 'sm:mt-2'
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
  const { clearAuthenticatedUser, user } = useAuth()
  const { dek, lockVault } = useVault()
  const { showToast } = useVaultToast()
  const [entries, setEntries] = useState([])
  const [vaultCount, setVaultCount] = useState(null)
  const [maxEntries, setMaxEntries] = useState(MAX_VAULT_ENTRIES)
  const [searchTerm, setSearchTerm] = useState('')
  const [emailFilter, setEmailFilter] = useState('all')
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [emails, setEmails] = useState({})
  const [emailErrors, setEmailErrors] = useState({})
  // The only plaintext passwords on this page, each removed after 30 seconds.
  const [revealed, setRevealed] = useState({})
  const [secrets] = useState(() =>
    createExpiringSecrets({ ttlMs: REVEAL_DURATION_MS, onChange: setRevealed })
  )
  const [weakPasswordTipId, setWeakPasswordTipId] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [revealingId, setRevealingId] = useState('')
  const [deletingId, setDeletingId] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState('')
  const [narrowViewportDeleteEntry, setNarrowViewportDeleteEntry] = useState(null)
  const [editingEntry, setEditingEntry] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')
  const visibleEntries = useMemo(
    () => filterVaultEntries(entries, searchTerm, emailFilter),
    [emailFilter, entries, searchTerm]
  )
  const hasActiveFilters = Boolean(searchTerm.trim()) || emailFilter !== 'all'

  // A decrypt that finishes after leaving the page must not keep the password.
  const isMounted = useRef(false)
  useEffect(() => {
    isMounted.current = true
    return () => {
      isMounted.current = false
    }
  }, [])

  useEffect(() => () => secrets.clear(), [secrets])

  const handleExpiredSession = useCallback(async (error) => {
    if (error instanceof AuthApiError && error.status === 401) {
      await lockVault()
      clearAuthenticatedUser()
      navigate('/login', { replace: true })
      return true
    }

    return false
  }, [clearAuthenticatedUser, lockVault, navigate])

  useEffect(() => {
    let active = true

    const fetchEntries = async () => {
      try {
        const result = await getVaultEntries()
        // Names and emails are decrypted for the list and search, never passwords.
        const namedEntries = await Promise.all(result.data.map(async (entry) => ({
          ...entry,
          website: await decryptVaultName(user.id, entry, dek).catch(() => 'Unreadable entry'),
        })))
        const emailResults = await Promise.all(result.data.map(async (entry) => {
          try {
            return [entry.id, await decryptVaultEmail(user.id, entry, dek)]
          } catch {
            return [entry.id, null]
          }
        }))
        if (active) {
          setErrorMessage('')
          setEntries(namedEntries)
          setEmails(Object.fromEntries(emailResults.filter(([, email]) => email !== null)))
          setEmailErrors(Object.fromEntries(emailResults.filter(([, email]) => email === null).map(([id]) => [id, true])))
          secrets.clear()
          setVaultCount(result.count ?? result.data.length)
          setMaxEntries(result.limit ?? MAX_VAULT_ENTRIES)
        }
      } catch (error) {
        if (!active) return
        if (await handleExpiredSession(error)) return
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
          setIsRefreshing(false)
        }
      }
    }

    fetchEntries()
    return () => {
      active = false
    }
  }, [dek, handleExpiredSession, refreshVersion, secrets, showToast, user.id])

  useEffect(() => {
    if (location.state?.notice) {
      showToast(location.state.notice)
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.pathname, location.state, navigate, showToast])

  const toggleReveal = async (entry) => {
    if (revealed[entry.id] !== undefined) {
      secrets.hide(entry.id)
      return
    }

    setRevealingId(entry.id)
    setErrorMessage('')
    try {
      const password = await decryptVaultPassword(user.id, entry, dek)
      if (isMounted.current) secrets.reveal(entry.id, password)
    } catch {
      const message = 'We could not decrypt this entry in your browser. The saved ciphertext was not changed.'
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
      setVaultCount((count) => count === null ? count : Math.max(0, count - 1))
      secrets.hide(id)
      setConfirmDeleteId('')
      setNarrowViewportDeleteEntry(null)
      showToast('Password removed from your vault.')
    } catch (error) {
      if (await handleExpiredSession(error)) return
      // Already deleted elsewhere: reload so the stale row disappears.
      if (error instanceof AuthApiError && error.status === 404) {
        setConfirmDeleteId('')
        setNarrowViewportDeleteEntry(null)
        setRefreshVersion((current) => current + 1)
      }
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
    if (window.matchMedia('(max-width: 1023px)').matches) {
      setNarrowViewportDeleteEntry(entry)
      return
    }

    setConfirmDeleteId(entry.id)
  }

  const handlePasswordUpdated = ({ entry: updated, email }) => {
    setEntries((current) => current.map((entry) =>
      // The server has no readable name, so keep the decrypted one.
      entry.id === updated.id ? { ...entry, ...updated, website: entry.website } : entry
    ))
    setEmails((current) => ({ ...current, [updated.id]: email }))
    secrets.hide(updated.id)
    setEditingEntry(null)
    showToast('Saved password updated.')
  }

  const openUpdateDialog = (entry) => {
    // Saving over an email that could not be read would silently erase it.
    if (emailErrors[entry.id]) {
      const message = 'This entry cannot be read, so it cannot be updated. Delete it and add it again.'
      setErrorMessage(message)
      showToast(message, 'error')
      return
    }
    setErrorMessage('')
    setEditingEntry({ ...entry, email: emails[entry.id] || '' })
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
              <RotatingLabel words={['Add a password', 'Add a secret']} />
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
                <RotatingLabel words={['passwords', 'secrets']} />
              </span>
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!isLoading && (
              <span className="shrink-0 whitespace-nowrap rounded-lg bg-neutral-100 px-2 py-1 text-[11px] font-bold text-neutral-600 font-jakarta sm:px-2.5 sm:text-xs">
                {hasActiveFilters
                  ? `${visibleEntries.length} of ${vaultCount ?? entries.length} matches`
                  : `${vaultCount ?? entries.length}/${maxEntries} saved`}
              </span>
            )}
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
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                maxLength={100}
                placeholder="Search entry names"
                aria-label="Search saved passwords by entry name"
                className="min-w-0 flex-1 bg-transparent py-2 text-sm text-neutral-900 outline-none placeholder:text-neutral-400"
              />
            </label>
            <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Filter by saved email">
              {[
                ['all', 'All'],
                ['with-email', 'With email'],
                ['without-email', 'Without email'],
              ].map(([filter, label]) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setEmailFilter(filter)}
                  aria-pressed={emailFilter === filter}
                  className={`min-h-9 rounded-xl border px-3 text-xs font-semibold transition ${emailFilter === filter
                    ? 'border-neutral-950 bg-neutral-950 text-white'
                    : 'border-neutral-200 bg-white text-neutral-600 hover:border-neutral-400 hover:text-neutral-950'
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
          </div>
        ) : null}

        {isLoading ? (
          <div className="mt-5 space-y-3" role="status" aria-label="Loading saved logins">
            <span className="sr-only">Loading your saved logins…</span>
            {[0, 1, 2].map((item) => (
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
        ) : visibleEntries.length === 0 && hasActiveFilters && vaultCount > 0 ? (
          <div className="mt-5 flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-white px-5 text-center font-space">
            <Search size={20} className="text-neutral-400" aria-hidden="true" />
            <h3 className="mt-3 text-base font-semibold text-neutral-950">No matching entries</h3>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('')
                setEmailFilter('all')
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
                      {emailErrors[entry.id] && (
                        <span title="This entry could not be read in your browser." className="shrink-0 text-xs font-medium text-red-700">
                          Details unavailable
                        </span>
                      )}
                    </div>
                    {emails[entry.id] && (
                      <p
                        title={emails[entry.id]}
                        className="mt-1 h-5 truncate text-sm font-medium leading-5 text-neutral-600 font-rope"
                      >
                        {emails[entry.id]}
                      </p>
                    )}
                  </div>
                  <div
                    key={revealed[entry.id] !== undefined ? 'revealed' : 'hidden'}
                    className={`vault-password-reveal relative col-span-2 row-start-2 flex h-10 min-w-0 items-center justify-between gap-2 rounded-lg border border-neutral-100 bg-neutral-50 px-3 sm:col-span-1 sm:col-start-2 ${entry.emailCiphertext ? 'sm:mt-4' : 'sm:mt-2'
                      }`}
                  >
                    <p
                      aria-live="polite"
                      className="max-h-6 min-w-0 flex-1 overflow-y-auto break-all font-jakarta font-medium text-sm leading-6 text-neutral-700"
                    >
                      {revealed[entry.id] ?? PASSWORD_MASK}
                    </p>
                    {revealed[entry.id] !== undefined && isWeakPassword(revealed[entry.id]) && (
                      <button
                        type="button"
                        aria-label={`Weak password guidance for ${entry.website}`}
                        aria-expanded={weakPasswordTipId === entry.id}
                        aria-controls={`weak-password-guidance-${entry.id}`}
                        onClick={() => setWeakPasswordTipId((currentId) =>
                          currentId === entry.id ? '' : entry.id
                        )}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') setWeakPasswordTipId('')
                        }}
                        className="group relative inline-flex size-7 shrink-0 items-center justify-center text-amber-700 outline-none hover:text-amber-900 focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2"
                      >
                        <AlertTriangle size={15} aria-hidden="true" />
                        <span
                          id={`weak-password-guidance-${entry.id}`}
                          role="tooltip"
                          className={`pointer-events-none absolute bottom-full right-0 z-20 mb-2 w-max max-w-[calc(100vw-2rem)] whitespace-nowrap rounded-lg bg-neutral-900 px-3 py-2 text-left text-xs font-medium leading-5 text-white shadow-lg transition-opacity group-hover:visible group-hover:opacity-100 ${weakPasswordTipId === entry.id ? 'visible opacity-100' : 'invisible opacity-0'
                            }`}
                        >
                          Weak password
                        </span>
                      </button>
                    )}
                  </div>
                  <div className="col-span-2 row-start-3 grid min-h-10 w-full grid-cols-3 gap-2 sm:col-span-1 sm:col-start-3 sm:row-start-2 sm:flex sm:w-auto sm:flex-nowrap sm:gap-1 sm:self-end lg:gap-2">
                    <button
                      type="button"
                      onClick={() => openUpdateDialog(entry)}
                      aria-label={`Update password for ${entry.website}`}
                      className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-neutral-950 bg-neutral-950 px-0 text-xs font-semibold text-white transition hover:bg-neutral-700 sm:min-h-10 sm:w-auto sm:border-neutral-200 sm:bg-transparent sm:px-2 sm:text-neutral-700 sm:hover:bg-neutral-50 lg:px-3"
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
                          : revealed[entry.id] !== undefined
                            ? `Hide password for ${entry.website}`
                            : `Reveal password for ${entry.website}`
                      }
                      className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-neutral-950 bg-neutral-950 px-0 text-xs font-semibold text-white transition hover:bg-neutral-700 disabled:cursor-wait disabled:opacity-60 font-rope sm:min-h-10 sm:w-auto sm:border-neutral-200 sm:bg-transparent sm:px-2 sm:text-neutral-700 sm:hover:bg-neutral-50 lg:px-3"
                    >
                      {revealingId === entry.id
                        ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />
                        : revealed[entry.id] !== undefined
                          ? <EyeOff size={15} aria-hidden="true" />
                          : <Eye size={15} aria-hidden="true" />}
                      <span className="hidden min-[420px]:inline sm:inline">
                        {revealingId === entry.id
                          ? 'Revealing…'
                          : revealed[entry.id] !== undefined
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
                          className="min-h-10 shrink-0 whitespace-nowrap rounded-lg bg-red-700 px-2 text-xs font-semibold text-white transition hover:bg-red-800 disabled:opacity-60 sm:px-2 lg:px-3"
                        >
                          {deletingId === entry.id ? 'Removing…' : 'Confirm removal'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId('')}
                          className="min-h-10 shrink-0 whitespace-nowrap rounded-lg border border-neutral-200 px-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 sm:px-2 lg:px-3"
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
      {narrowViewportDeleteEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/50 p-4 lg:hidden font-rope font-bold">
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
                {narrowViewportDeleteEntry.website}
              </span> from your vault.
            </p>
            <div className="mt-5 flex flex-col-reverse gap-3">
              <button
                type="button"
                onClick={() => setNarrowViewportDeleteEntry(null)}
                disabled={deletingId === narrowViewportDeleteEntry.id}
                className="min-h-11 rounded-xl border border-neutral-300 px-4 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(narrowViewportDeleteEntry.id)}
                disabled={deletingId === narrowViewportDeleteEntry.id}
                className="min-h-11 rounded-xl bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
              >
                {deletingId === narrowViewportDeleteEntry.id ? 'Removing…' : 'Delete sign-in'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

export default PasswordPage
