import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LoaderCircle, LockKeyhole } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../../app/useAuth'
import { AuthApiError, getAuthErrorMessage, logoutAccount } from '../../auth/api/authApi'
import { useVaultToast } from './useVaultToast'
import { getVaultKey } from '../api/vaultApi'
import { verifyVaultKey } from '../crypto/vaultCrypto'
import {
  getTrustedVaultKey,
  removeTrustedVaultKey,
  storeTrustedVaultKey,
} from '../crypto/vaultKeyStorage'
import { clearActivity, isIdleExpired, markActivity } from '../utils/idleLock'
import { useIdleLock } from './useIdleLock'
import VaultAccessGate from './VaultAccessGate'
import { VaultContext } from './vaultContext'

const VaultLoading = () => (
  <main className="flex min-h-screen items-center justify-center bg-neutral-50 px-5">
    <div role="status" className="flex items-center gap-3 text-sm text-neutral-600">
      <LoaderCircle size={20} className="animate-spin" aria-hidden="true" />
      Preparing your encrypted vault...
    </div>
  </main>
)

const VaultLockTransition = ({ onComplete }) => {
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timeoutId = window.setTimeout(onComplete, prefersReducedMotion ? 0 : 680)
    return () => window.clearTimeout(timeoutId)
  }, [onComplete])

  return (
    <main
      role="status"
      aria-live="polite"
      className="vault-lock-transition fixed inset-0 z-60 flex min-h-screen flex-col items-center justify-center bg-neutral-950 px-5 text-center text-white"
    >
      <span className="vault-lock-orbit relative flex size-20 items-center justify-center rounded-3xl border border-white/15 bg-white/10">
        <LockKeyhole size={32} className="vault-lock-icon" aria-hidden="true" />
      </span>
      <h1 className="mt-7 font-space text-2xl font-semibold">Vault locked</h1>
      <p className="mt-2 text-sm text-neutral-300">Your saved credentials are secure.</p>
    </main>
  )
}

const VaultLockedLanding = ({ onUnlock, onLogout }) => {
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [error, setError] = useState('')

  const handleLogout = async () => {
    if (isLoggingOut) return
    setIsLoggingOut(true)
    setError('')
    try {
      await onLogout()
    } catch (logoutError) {
      setError(getAuthErrorMessage(logoutError, 'We could not log you out. Please try again.'))
    } finally {
      setIsLoggingOut(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-50 px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-neutral-200 bg-white p-7 text-center shadow-sm sm:p-9">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-neutral-100 text-neutral-700">
          <LockKeyhole size={24} aria-hidden="true" />
        </span>
        <h1 className="mt-5 font-space text-2xl font-semibold tracking-tight text-neutral-950">Vault is locked</h1>
        <p className="mt-2 text-sm leading-6 text-neutral-600">Your saved entries are hidden. Unlock your vault when you’re ready to continue.</p>
        {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-left text-sm text-red-800">{error}</p>}
        <button
          type="button"
          onClick={onUnlock}
          className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800"
        >
          Unlock vault
        </button>
        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 px-4 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLoggingOut && <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />}
          {isLoggingOut ? 'Logging out...' : 'Log out'}
        </button>
      </section>
    </main>
  )
}

export const VaultProvider = ({ children }) => {
  const { user, clearAuthenticatedUser } = useAuth()
  const { showToast } = useVaultToast()
  const navigate = useNavigate()
  const [status, setStatus] = useState('loading')
  const [keyRecord, setKeyRecord] = useState(null)
  const [dek, setDek] = useState(null)
  const [storageWarning, setStorageWarning] = useState('')
  const [isRememberedOnDevice, setIsRememberedOnDevice] = useState(false)
  const [isLockAnimationVisible, setIsLockAnimationVisible] = useState(false)
  const [isLockLandingVisible, setIsLockLandingVisible] = useState(false)

  // navigate changes on every page change and isRememberedOnDevice right after an
  // unlock. Callbacks read them through refs, so they stay the same and do not
  // make the vault key or the entry list load again.
  const navigateRef = useRef(navigate)
  const isRememberedRef = useRef(isRememberedOnDevice)
  useEffect(() => {
    navigateRef.current = navigate
    isRememberedRef.current = isRememberedOnDevice
  }, [isRememberedOnDevice, navigate])

  const readVaultKey = useCallback(async () => {
    const result = await getVaultKey()
    if (!result.data) return { status: 'setup', keyRecord: null, dek: null, warning: '', remembered: false }

    try {
      let trustedKey = await getTrustedVaultKey(user.id)
      // A key left behind by a closed tab must not outlive the idle limit.
      if (trustedKey && isIdleExpired(user.id)) {
        await removeTrustedVaultKey(user.id)
        trustedKey = null
      }
      if (trustedKey) {
        let isValidKey = false
        try {
          isValidKey = await verifyVaultKey(user.id, result.data.keyCheck, trustedKey)
        } catch {
          isValidKey = false
        }
        if (isValidKey) {
          return { status: 'unlocked', keyRecord: result.data, dek: trustedKey, warning: '', remembered: true }
        }
        await removeTrustedVaultKey(user.id)
      }
    } catch {
      return {
        status: 'locked',
        keyRecord: result.data,
        dek: null,
        warning: 'Trusted-device storage is unavailable. Unlock with your passphrase or recovery key.',
        remembered: false,
      }
    }

    return { status: 'locked', keyRecord: result.data, dek: null, warning: '', remembered: false }
  }, [user.id])

  const handleLoadError = useCallback(async (error) => {
    if (error instanceof AuthApiError && error.status === 401) {
      try {
        await removeTrustedVaultKey(user.id)
      } catch {
        showToast('Your session expired, but this browser could not remove its remembered vault key.', 'error')
      }
      clearAuthenticatedUser()
      navigateRef.current('/login', { replace: true })
      return
    }
    setStatus('error')
  }, [clearAuthenticatedUser, showToast, user.id])

  useEffect(() => {
    let active = true
    readVaultKey()
      .then((loadedVault) => {
        if (!active) return
        setStatus(loadedVault.status)
        setKeyRecord(loadedVault.keyRecord)
        setDek(loadedVault.dek)
        setStorageWarning(loadedVault.warning)
        setIsRememberedOnDevice(loadedVault.remembered)
      })
      .catch((error) => {
        if (active) void handleLoadError(error)
      })

    return () => {
      active = false
    }
  }, [handleLoadError, readVaultKey])

  const retryLoadingVaultKey = async () => {
    setStatus('loading')
    try {
      const loadedVault = await readVaultKey()
      setStatus(loadedVault.status)
      setKeyRecord(loadedVault.keyRecord)
      setDek(loadedVault.dek)
      setStorageWarning(loadedVault.warning)
      setIsRememberedOnDevice(loadedVault.remembered)
    } catch (error) {
      await handleLoadError(error)
    }
  }

  const unlock = useCallback(async (key, nextRecord = keyRecord) => {
    if (!await verifyVaultKey(user.id, nextRecord.keyCheck, key)) {
      throw new Error('Vault key verification failed.')
    }

    markActivity(user.id)
    setKeyRecord(nextRecord)
    setDek(key)
    setStatus('unlocked')
    try {
      await storeTrustedVaultKey(user.id, key)
      setIsRememberedOnDevice(true)
      setStorageWarning('')
    } catch {
      setIsRememberedOnDevice(false)
      setStorageWarning('This browser could not remember the unlocked vault. You may need to unlock again after a refresh.')
    }
  }, [keyRecord, user.id])

  const lockVault = useCallback(async () => {
    clearActivity(user.id)
    setDek(null)
    setStatus('locked')
    setIsLockAnimationVisible(true)
    setIsLockLandingVisible(true)
    if (isRememberedRef.current) {
      try {
        await removeTrustedVaultKey(user.id)
        setIsRememberedOnDevice(false)
        setStorageWarning('')
      } catch {
        const warning = 'Vault locked in this tab, but the remembered device key could not be removed.'
        setStorageWarning(warning)
        showToast(warning, 'error')
      }
    } else {
      setStorageWarning('')
    }
  }, [showToast, user.id])
  const finishLockAnimation = useCallback(() => setIsLockAnimationVisible(false), [])

  // Used when signing out: removes the device key without showing the lock screen.
  const forgetVaultKey = useCallback(async () => {
    clearActivity(user.id)
    try {
      await removeTrustedVaultKey(user.id)
    } catch {
      showToast('This browser could not remove its remembered vault key. Clear this site’s data on shared devices.', 'error')
    }
  }, [showToast, user.id])

  useIdleLock({ userId: user.id, enabled: status === 'unlocked', onIdle: lockVault })

  const logoutFromLockedVault = useCallback(async () => {
    clearActivity(user.id)
    let rememberedKeyRemovalFailed = false
    try {
      await removeTrustedVaultKey(user.id)
    } catch {
      rememberedKeyRemovalFailed = true
    }

    try {
      await logoutAccount()
    } catch (error) {
      if (!(error instanceof AuthApiError) || error.status !== 401) {
        throw error
      }
    }

    clearAuthenticatedUser('/')
    navigate('/', { replace: true })
    if (rememberedKeyRemovalFailed) {
      showToast('You logged out, but this browser could not remove its remembered vault key. Clear this site’s browser data on shared devices.', 'error')
    }
  }, [clearAuthenticatedUser, navigate, showToast, user.id])

  const value = useMemo(() => ({
    dek,
    isUnlocked: status === 'unlocked',
    isRememberedOnDevice,
    lockVault,
    forgetVaultKey,
    keyRecord,
  }), [dek, forgetVaultKey, isRememberedOnDevice, keyRecord, lockVault, status])

  if (status === 'loading') return <VaultLoading />
  if (status === 'error') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-neutral-50 px-4 py-10">
        <section className="max-w-md text-center">
          <h1 className="text-xl font-semibold text-neutral-950">Vault unavailable</h1>
          <p className="mt-2 text-sm leading-6 text-neutral-600">We could not load your vault metadata. Your encrypted entries have not been changed.</p>
          <button type="button" onClick={retryLoadingVaultKey} className="mt-5 min-h-10 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white">Try again</button>
        </section>
      </main>
    )
  }

  return (
    <VaultContext.Provider value={value}>
      {status === 'unlocked' && storageWarning && (
        <p role="status" className="fixed inset-x-0 top-0 z-50 bg-amber-100 px-4 py-2 text-center text-xs font-medium text-amber-950">
          {storageWarning}
        </p>
      )}
      {isLockAnimationVisible
        ? <VaultLockTransition onComplete={finishLockAnimation} />
        : status === 'unlocked'
        ? children
        : isLockLandingVisible && status === 'locked'
        ? (
          <VaultLockedLanding
            onUnlock={() => setIsLockLandingVisible(false)}
            onLogout={logoutFromLockedVault}
          />
        )
        : (
          <VaultAccessGate
            isSetup={status === 'setup'}
            keyRecord={keyRecord}
            onUnlock={unlock}
            onLogout={logoutFromLockedVault}
            onSetupComplete={async (record, key) => {
              markActivity(user.id)
              setKeyRecord(record)
              setDek(key)
              setStatus('unlocked')
              try {
                await storeTrustedVaultKey(user.id, key)
                setIsRememberedOnDevice(true)
                setStorageWarning('')
              } catch {
                setIsRememberedOnDevice(false)
                setStorageWarning('This browser could not remember the unlocked vault. You may need to unlock again after a refresh.')
              }
            }}
            storageWarning={storageWarning}
          />
        )}
    </VaultContext.Provider>
  )
}
