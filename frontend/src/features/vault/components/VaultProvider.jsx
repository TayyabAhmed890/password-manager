import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, Download, Eye, EyeOff, LoaderCircle, LockKeyhole, LogOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../../app/useAuth'
import { AuthApiError, getAuthErrorMessage, logoutAccount } from '../../auth/api/authApi'
import { useVaultToast } from './useVaultToast'
import {
  createVaultKey,
  getVaultKey,
  updateVaultKey,
} from '../api/vaultApi'
import {
  createVaultSetup,
  unlockVaultWithPassphrase,
  resetVaultWithRecoveryKey,
  validateVaultPassphrase,
  verifyVaultKey,
} from '../crypto/vaultCrypto'
import {
  getTrustedVaultKey,
  removeTrustedVaultKey,
  storeTrustedVaultKey,
} from '../crypto/vaultKeyStorage'
import { clearActivity, isIdleExpired, markActivity } from '../utils/idleLock'
import { useIdleLock } from './useIdleLock'
import { VaultContext } from './vaultContext'

const VaultLoading = () => (
  <main className="flex min-h-screen items-center justify-center bg-neutral-50 px-5">
    <div role="status" className="flex items-center gap-3 text-sm text-neutral-600">
      <LoaderCircle size={20} className="animate-spin" aria-hidden="true" />
      Preparing your encrypted vault...
    </div>
  </main>
)

const VaultPanel = ({
  children,
  error,
  isWorking,
  isLoggingOut,
  canSubmit = true,
  onSubmit,
  onLogout,
  title,
  description,
  buttonText,
}) => (
  <main className="flex min-h-screen items-center justify-center bg-neutral-50 px-4 py-10">
    <section className="w-full max-w-lg rounded-3xl border border-neutral-200 bg-white p-6 shadow-sm sm:p-9">
      <h1 className="text-2xl font-semibold tracking-tight text-neutral-950 font-space">{title}</h1>
      <p className="mt-2 text-sm leading-6 text-neutral-600">{description}</p>
      {error && (
        <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-5 text-red-800">
          {error}
        </p>
      )}
      <form className="mt-6 space-y-4" onSubmit={onSubmit}>
        {children}
        <button
          type="submit"
          disabled={isWorking || isLoggingOut || !canSubmit}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isWorking && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
          {isWorking ? 'Please wait...' : buttonText}
        </button>
      </form>
      <button
        type="button"
        onClick={onLogout}
        disabled={isLoggingOut}
        className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-neutral-200 px-4 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isLoggingOut
          ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />
          : <LogOut size={15} aria-hidden="true" />}
        {isLoggingOut ? 'Logging out...' : 'Log out'}
      </button>
    </section>
  </main>
)

const inputClass = 'min-h-12 w-full rounded-xl border border-neutral-300 bg-white px-4 text-sm outline-none focus:border-neutral-950 focus:ring-2 focus:ring-neutral-950/10'

const VaultPasswordField = ({
  id,
  label,
  value,
  onChange,
  isVisible,
  onToggleVisibility,
  ...inputProps
}) => (
  <div>
    <label htmlFor={id} className="block text-sm font-medium text-neutral-800">{label}</label>
    <div className="relative mt-2">
      <input
        {...inputProps}
        id={id}
        type={isVisible ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} pr-12`}
      />
      <button
        type="button"
        onClick={onToggleVisibility}
        aria-label={`${isVisible ? 'Hide' : 'Show'} ${label.toLocaleLowerCase()}`}
        aria-pressed={isVisible}
        className="absolute inset-y-0 right-1 inline-flex w-10 items-center justify-center rounded-lg text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-950"
      >
        {isVisible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
      </button>
    </div>
  </div>
)

const VaultRecoveryKeyPanel = ({
  vaultRecoveryKey,
  onCopy,
  onDownload,
  actionStatus,
}) => (
  <div className="space-y-4">
    <div className="rounded-2xl border border-neutral-300 bg-white p-4 sm:p-5">
      <p className="text-center text-xs font-semibold uppercase tracking-wide text-neutral-500">Vault recovery key</p>
      <p className="mt-2 break-all text-center font-mono text-base font-semibold tracking-[0.12em] text-neutral-950 sm:text-lg">
        {vaultRecoveryKey}
      </p>
      <p className="mt-2 text-center text-xs leading-5 text-neutral-500">
        Recovers your vault if you forget its passphrase.
      </p>
    </div>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <button
        type="button"
        onClick={onCopy}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-5 text-sm font-bold text-neutral-800 transition hover:border-neutral-500 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 font-space"
      >
        {actionStatus === 'copied' ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
        {actionStatus === 'copied' ? 'Copied' : 'Copy recovery key'}
      </button>
      <button
        type="button"
        onClick={onDownload}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-5 text-sm font-bold text-neutral-800 transition hover:border-neutral-500 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 font-space"
      >
        {actionStatus === 'downloaded' ? <Check size={17} aria-hidden="true" /> : <Download size={17} aria-hidden="true" />}
        {actionStatus === 'downloaded' ? 'Download started' : 'Download recovery key'}
      </button>
    </div>
    {actionStatus && (
      <p role="status" aria-live="polite" className="text-center text-xs leading-5 text-emerald-800">
        {actionStatus === 'copied'
          ? 'Vault recovery key copied to clipboard.'
          : 'Recovery key download started. Keep the unencrypted file somewhere private.'}
      </p>
    )}
  </div>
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

const VaultAccessGate = ({ isSetup, keyRecord, onUnlock, onSetupComplete, onLogout, storageWarning }) => {
  const {
    user,
    clearAuthenticatedUser,
  } = useAuth()
  const { showToast } = useVaultToast()
  const navigate = useNavigate()
  const [passphrase, setPassphrase] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [recoveryKey, setRecoveryKey] = useState('')
  const [setupDraft, setSetupDraft] = useState(null)
  const [recoveryAcknowledged, setRecoveryAcknowledged] = useState(false)
  const [recoveryDraft, setRecoveryDraft] = useState(null)
  const [newPassphrase, setNewPassphrase] = useState('')
  const [newPassphraseConfirmation, setNewPassphraseConfirmation] = useState('')
  const [recoveryKeyAction, setRecoveryKeyAction] = useState('')
  const [visiblePassphrases, setVisiblePassphrases] = useState({})
  const [unlockMethod, setUnlockMethod] = useState('passphrase')
  const [isWorking, setIsWorking] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [error, setError] = useState('')

  const togglePassphraseVisibility = (field) => {
    setVisiblePassphrases((current) => ({ ...current, [field]: !current[field] }))
  }

  const handleApiError = async (requestError, fallback) => {
    if (requestError instanceof AuthApiError && requestError.status === 401) {
      try {
        await removeTrustedVaultKey(user.id)
      } catch {
        showToast('Your session expired and this browser could not remove its remembered vault key.', 'error')
      }
      clearAuthenticatedUser()
      navigate('/login', { replace: true })
      return
    }
    setError(fallback)
  }

  const downloadRecoveryKey = (vaultRecoveryKey) => {
    setError('')
    let objectUrl = ''
    let link
    try {
      const contents = [
        'KEYNEST VAULT RECOVERY KEY',
        '',
        'VAULT RECOVERY KEY',
        'Purpose: Recover access to your vault if you forget its passphrase.',
        vaultRecoveryKey,
        '',
        'SECURITY',
        'This key is separate from your account recovery code.',
        'It is not your vault passphrase.',
        'This file is not encrypted. Store it privately offline. Do not share or upload it.',
      ].join('\n')
      const file = new Blob([contents], { type: 'text/plain;charset=utf-8' })
      objectUrl = URL.createObjectURL(file)
      link = document.createElement('a')
      link.href = objectUrl
      link.download = 'keynest-vault-recovery-key.txt'
      document.body.appendChild(link)
      link.click()
      setRecoveryKeyAction('downloaded')
    } catch {
      setRecoveryKeyAction('')
      setError('The download could not be created. Copy the recovery key and save it somewhere private.')
    } finally {
      link?.remove()
      if (objectUrl) window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0)
    }
  }

  const copyRecoveryKey = async (vaultRecoveryKey) => {
    try {
      await navigator.clipboard.writeText(vaultRecoveryKey)
      setError('')
      setRecoveryKeyAction('copied')
    } catch {
      setRecoveryKeyAction('')
      setError('Copy was unavailable. Select and copy the vault recovery key manually.')
    }
  }

  useEffect(() => {
    if (!recoveryKeyAction) return undefined

    const timeoutId = window.setTimeout(() => setRecoveryKeyAction(''), 2500)
    return () => window.clearTimeout(timeoutId)
  }, [recoveryKeyAction])

  const handleLogout = async () => {
    if (isLoggingOut || isWorking) return
    setError('')
    setIsLoggingOut(true)
    try {
      await onLogout()
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError, 'We could not log you out. Please try again.'))
    } finally {
      setIsLoggingOut(false)
    }
  }

  const startSetup = async (event) => {
    event.preventDefault()
    if (!validateVaultPassphrase(passphrase)) {
      setError('Use a vault passphrase between 14 and 128 characters.')
      return
    }
    if (passphrase !== confirmation) {
      setError('The passphrases do not match.')
      return
    }

    setError('')
    setIsWorking(true)
    try {
      setSetupDraft(await createVaultSetup(user.id, passphrase))
    } catch {
      setError('Secure browser cryptography is unavailable. Try a supported, up-to-date browser.')
    } finally {
      setIsWorking(false)
    }
  }

  const finishSetup = async (event) => {
    event.preventDefault()
    if (!recoveryAcknowledged || !setupDraft || isWorking) return

    setError('')
    setIsWorking(true)
    try {
      const result = await createVaultKey(setupDraft.keyRecord)
      await onSetupComplete(result.data, setupDraft.dek)
    } catch (requestError) {
      await handleApiError(requestError, 'We could not save your vault setup. Keep your recovery key safe and try again.')
    } finally {
      setIsWorking(false)
    }
  }

  const unlockWithPassphrase = async (event) => {
    event.preventDefault()
    if (isWorking || !keyRecord) return
    setError('')
    setIsWorking(true)
    try {
      const key = await unlockVaultWithPassphrase(user.id, keyRecord, passphrase)
      await onUnlock(key)
    } catch {
      setError('That passphrase did not unlock this vault. Check it and try again.')
    } finally {
      setIsWorking(false)
    }
  }

  const prepareRecovery = async (event) => {
    event.preventDefault()
    if (isWorking || !keyRecord) return
    if (!validateVaultPassphrase(newPassphrase)) {
      setError('Use a new vault passphrase between 14 and 128 characters.')
      return
    }
    if (newPassphrase !== newPassphraseConfirmation) {
      setError('The new passphrases do not match.')
      return
    }

    setError('')
    setIsWorking(true)
    try {
      const draft = await resetVaultWithRecoveryKey(
        user.id,
        keyRecord,
        recoveryKey.trim(),
        newPassphrase
      )
      setRecoveryAcknowledged(false)
      setRecoveryDraft(draft)
    } catch {
      setError('Recovery could not unlock this vault. Check the key and passphrase and try again.')
    } finally {
      setIsWorking(false)
    }
  }

  const finishRecovery = async (event) => {
    event.preventDefault()
    if (!recoveryAcknowledged || !recoveryDraft || isWorking) return
    setError('')
    setIsWorking(true)
    try {
      const result = await updateVaultKey({
        ...recoveryDraft.keyRecord,
        keyVersion: keyRecord.keyVersion,
      })
      await onUnlock(recoveryDraft.dek, result.data)
    } catch (requestError) {
      await handleApiError(requestError, 'We could not confirm the recovery update. Keep the new key visible and reload vault metadata before retrying.')
    } finally {
      setIsWorking(false)
    }
  }

  if (!isSetup && recoveryDraft) {
    return (
      <VaultPanel
        title="Save your vault recovery key"
        description="Use this key to recover vault access if you forget your vault passphrase."
        error={error || storageWarning}
        isWorking={isWorking}
        isLoggingOut={isLoggingOut}
        onLogout={handleLogout}
        canSubmit={recoveryAcknowledged}
        onSubmit={finishRecovery}
        buttonText="Rotate keys and unlock"
      >
        <VaultRecoveryKeyPanel
          vaultRecoveryKey={recoveryDraft.recoveryKey}
          onCopy={() => copyRecoveryKey(recoveryDraft.recoveryKey)}
          onDownload={() => downloadRecoveryKey(recoveryDraft.recoveryKey)}
          actionStatus={recoveryKeyAction}
        />
        <p className="text-xs leading-5 text-amber-800">
          The download is unencrypted and contains only this vault recovery key, not your account recovery code or passphrase. Store it privately offline.
        </p>
        <label className="flex items-start gap-3 text-sm leading-5 text-neutral-700">
          <input type="checkbox" checked={recoveryAcknowledged} onChange={(event) => setRecoveryAcknowledged(event.target.checked)} className="mt-1 size-4 accent-neutral-950" />
          I have saved my current vault recovery key somewhere safe.
        </label>
        <p className="text-xs leading-5 text-neutral-500">This browser will remember the unlocked vault after recovery. Lock it to remove local access.</p>
      </VaultPanel>
    )
  }

  if (isSetup && setupDraft) {
    return (
      <VaultPanel
        title="Save your vault recovery key"
        description="This key recovers your vault if you forget your vault passphrase."
        error={error || storageWarning}
        isWorking={isWorking}
        isLoggingOut={isLoggingOut}
        onLogout={handleLogout}
        canSubmit={recoveryAcknowledged}
        onSubmit={finishSetup}
        buttonText="Create encrypted vault"
      >
        <VaultRecoveryKeyPanel
          vaultRecoveryKey={setupDraft.recoveryKey}
          onCopy={() => copyRecoveryKey(setupDraft.recoveryKey)}
          onDownload={() => downloadRecoveryKey(setupDraft.recoveryKey)}
          actionStatus={recoveryKeyAction}
        />
        <p className="text-xs leading-5 text-amber-800">
          The download is unencrypted and contains only this vault recovery key, not your account recovery code or passphrase. Store it privately offline.
        </p>
        <label className="flex items-start gap-3 text-sm leading-5 text-neutral-700">
          <input
            type="checkbox"
            checked={recoveryAcknowledged}
            onChange={(event) => setRecoveryAcknowledged(event.target.checked)}
            className="mt-1 size-4 accent-neutral-950"
          />
          I have saved my vault recovery key somewhere safe.
        </label>
        <p className="text-xs leading-5 text-neutral-500">This browser will remember the unlocked vault after setup. Lock it to remove local access.</p>
      </VaultPanel>
    )
  }

  if (isSetup) {
    return (
      <VaultPanel
        title="Set your vault passphrase"
        description="Choose a passphrase you can remember. You will use it to unlock this vault."
        error={error}
        isWorking={isWorking}
        isLoggingOut={isLoggingOut}
        onLogout={handleLogout}
        onSubmit={startSetup}
        buttonText="Generate recovery key"
      >
        <VaultPasswordField
          id="vault-passphrase"
          label="Vault passphrase"
          value={passphrase}
          onChange={setPassphrase}
          isVisible={Boolean(visiblePassphrases.passphrase)}
          onToggleVisibility={() => togglePassphraseVisibility('passphrase')}
          autoComplete="new-password"
          minLength={14}
          maxLength={128}
          required
        />
        <p className="-mt-2 text-xs leading-5 text-neutral-500">Use at least 14 characters.</p>
        <VaultPasswordField
          id="vault-passphrase-confirmation"
          label="Confirm vault passphrase"
          value={confirmation}
          onChange={setConfirmation}
          isVisible={Boolean(visiblePassphrases.confirmation)}
          onToggleVisibility={() => togglePassphraseVisibility('confirmation')}
          autoComplete="new-password"
          minLength={14}
          maxLength={128}
          required
        />
        {confirmation && (
          <p role="status" className={`-mt-2 text-xs ${passphrase === confirmation ? 'text-emerald-700' : 'text-neutral-500'}`}>
            {passphrase === confirmation ? 'Passphrases match.' : 'Passphrases do not match yet.'}
          </p>
        )}
      </VaultPanel>
    )
  }

  return (
    <VaultPanel
      title="Unlock your vault"
      description="Enter your vault passphrase or recovery key to access saved entries."
      error={error || storageWarning}
      isWorking={isWorking}
      isLoggingOut={isLoggingOut}
      onLogout={handleLogout}
      onSubmit={unlockMethod === 'passphrase' ? unlockWithPassphrase : prepareRecovery}
      buttonText={unlockMethod === 'passphrase' ? 'Unlock vault' : 'Prepare recovery'}
    >
      <div className="flex rounded-xl bg-neutral-100 p-1 text-sm">
        <button type="button" onClick={() => { setUnlockMethod('passphrase'); setRecoveryDraft(null); setError('') }} aria-pressed={unlockMethod === 'passphrase'} className={`min-h-9 flex-1 rounded-lg px-3 ${unlockMethod === 'passphrase' ? 'bg-white font-semibold shadow-sm' : 'text-neutral-600'}`}>Passphrase</button>
        <button type="button" onClick={() => { setUnlockMethod('recovery'); setRecoveryDraft(null); setError('') }} aria-pressed={unlockMethod === 'recovery'} className={`min-h-9 flex-1 rounded-lg px-3 ${unlockMethod === 'recovery' ? 'bg-white font-semibold shadow-sm' : 'text-neutral-600'}`}>Recovery key</button>
      </div>
      {unlockMethod === 'passphrase' ? (
        <VaultPasswordField
          id="unlock-vault-passphrase"
          label="Vault passphrase"
          value={passphrase}
          onChange={setPassphrase}
          isVisible={Boolean(visiblePassphrases.unlock)}
          onToggleVisibility={() => togglePassphraseVisibility('unlock')}
          autoComplete="current-password"
          maxLength={128}
          required
        />
      ) : (
        <>
          <label className="block text-sm font-medium text-neutral-800">
            Vault recovery key
            <input autoComplete="off" autoCapitalize="none" spellCheck="false" type="text" value={recoveryKey} onChange={(event) => setRecoveryKey(event.target.value)} required className={`${inputClass} mt-2 font-mono`} />
          </label>
          <VaultPasswordField
            id="new-vault-passphrase"
            label="New vault passphrase"
            value={newPassphrase}
            onChange={setNewPassphrase}
            isVisible={Boolean(visiblePassphrases.newPassphrase)}
            onToggleVisibility={() => togglePassphraseVisibility('newPassphrase')}
            autoComplete="new-password"
            minLength={14}
            maxLength={128}
            required
          />
          <VaultPasswordField
            id="new-vault-passphrase-confirmation"
            label="Confirm new vault passphrase"
            value={newPassphraseConfirmation}
            onChange={setNewPassphraseConfirmation}
            isVisible={Boolean(visiblePassphrases.newPassphraseConfirmation)}
            onToggleVisibility={() => togglePassphraseVisibility('newPassphraseConfirmation')}
            autoComplete="new-password"
            minLength={14}
            maxLength={128}
            required
          />
        </>
      )}
      
    </VaultPanel>
  )
}

