import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../../app/useAuth'
import { AuthApiError, getAuthErrorMessage } from '../../auth/api/authApi'
import { useVaultToast } from './useVaultToast'
import { createVaultKey, updateVaultKey } from '../api/vaultApi'
import {
  createVaultSetup,
  resetVaultWithRecoveryKey,
  unlockVaultWithPassphrase,
  validateVaultPassphrase,
} from '../crypto/vaultCrypto'
import { removeTrustedVaultKey } from '../crypto/vaultKeyStorage'
import VaultPassphraseSetupForm from './VaultPassphraseSetupForm'
import VaultRecoveryKeyStep from './VaultRecoveryKeyStep'
import VaultUnlockForm from './VaultUnlockForm'

const VaultAccessGate = ({
  isSetup,
  keyRecord,
  onUnlock,
  onSetupComplete,
  onLogout,
  storageWarning,
}) => {
  const { user, clearAuthenticatedUser } = useAuth()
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
  const [hasReadPassphraseGuidance, setHasReadPassphraseGuidance] = useState(false)
  const [recoveryKeyAction, setRecoveryKeyAction] = useState('')
  const [visiblePassphrases, setVisiblePassphrases] = useState({})
  const [unlockMethod, setUnlockMethod] = useState('passphrase')
  const [isWorking, setIsWorking] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [error, setError] = useState('')
  const shouldShowPassphraseGuidance =
    !hasReadPassphraseGuidance && (isSetup || unlockMethod === 'recovery')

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
      <VaultRecoveryKeyStep
        title="Save your vault recovery key"
        description="Use this key to recover vault access if you forget your vault passphrase."
        error={error || storageWarning}
        isWorking={isWorking}
        isLoggingOut={isLoggingOut}
        onLogout={handleLogout}
        canSubmit={recoveryAcknowledged}
        onSubmit={finishRecovery}
        buttonText="Rotate keys and unlock"
        recoveryKey={recoveryDraft.recoveryKey}
        onCopy={() => copyRecoveryKey(recoveryDraft.recoveryKey)}
        onDownload={() => downloadRecoveryKey(recoveryDraft.recoveryKey)}
        actionStatus={recoveryKeyAction}
        onAcknowledgeChange={(event) => setRecoveryAcknowledged(event.target.checked)}
        acknowledgmentText="I have saved my current vault recovery key somewhere safe."
        helperText="This browser will remember the unlocked vault after recovery. Lock it to remove local access."
      />
    )
  }

  if (isSetup && setupDraft) {
    return (
      <VaultRecoveryKeyStep
        title="Save your vault recovery key"
        description="This key recovers your vault if you forget your vault passphrase."
        error={error || storageWarning}
        isWorking={isWorking}
        isLoggingOut={isLoggingOut}
        onLogout={handleLogout}
        canSubmit={recoveryAcknowledged}
        onSubmit={finishSetup}
        buttonText="Create encrypted vault"
        recoveryKey={setupDraft.recoveryKey}
        onCopy={() => copyRecoveryKey(setupDraft.recoveryKey)}
        onDownload={() => downloadRecoveryKey(setupDraft.recoveryKey)}
        actionStatus={recoveryKeyAction}
        onAcknowledgeChange={(event) => setRecoveryAcknowledged(event.target.checked)}
        acknowledgmentText="I have saved my vault recovery key somewhere safe."
        helperText="This browser will remember the unlocked vault after setup. Lock it to remove local access."
      />
    )
  }

  if (isSetup) {
    return (
      <VaultPassphraseSetupForm
        passphrase={passphrase}
        onPassphraseChange={setPassphrase}
        confirmation={confirmation}
        onConfirmationChange={setConfirmation}
        isPassphraseVisible={Boolean(visiblePassphrases.passphrase)}
        isConfirmationVisible={Boolean(visiblePassphrases.confirmation)}
        onTogglePassphraseVisibility={() => togglePassphraseVisibility('passphrase')}
        onToggleConfirmationVisibility={() => togglePassphraseVisibility('confirmation')}
        showGuidance={!hasReadPassphraseGuidance}
        onAcknowledgeGuidance={() => setHasReadPassphraseGuidance(true)}
        error={error}
        isWorking={isWorking}
        isLoggingOut={isLoggingOut}
        onLogout={handleLogout}
        onSubmit={startSetup}
      />
    )
  }

  return (
    <VaultUnlockForm
      unlockMethod={unlockMethod}
      onSelectUnlockMethod={(method) => {
        setUnlockMethod(method)
        setRecoveryDraft(null)
        setError('')
      }}
      passphrase={passphrase}
      onPassphraseChange={setPassphrase}
      recoveryKey={recoveryKey}
      onRecoveryKeyChange={setRecoveryKey}
      newPassphrase={newPassphrase}
      onNewPassphraseChange={setNewPassphrase}
      newPassphraseConfirmation={newPassphraseConfirmation}
      onNewPassphraseConfirmationChange={setNewPassphraseConfirmation}
      visiblePassphrases={visiblePassphrases}
      onTogglePassphraseVisibility={togglePassphraseVisibility}
      showGuidance={shouldShowPassphraseGuidance}
      onAcknowledgeGuidance={() => setHasReadPassphraseGuidance(true)}
      error={error || storageWarning}
      isWorking={isWorking}
      isLoggingOut={isLoggingOut}
      onLogout={handleLogout}
      onSubmit={unlockMethod === 'passphrase' ? unlockWithPassphrase : prepareRecovery}
    />
  )
}

export default VaultAccessGate
