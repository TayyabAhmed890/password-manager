import { useState } from 'react'
import { LoaderCircle, Mail, Minus, Plus, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../../app/useAuth'
import { AuthApiError, getAuthErrorMessage } from '../../auth/api/authApi'
import { isValidEmail } from '../../auth/utils/authValidation'
import PasswordField from '../../auth/components/PasswordField'
import { updateVaultEntry } from '../api/vaultApi'
import PasswordStrengthMeter from './PasswordStrengthMeter'
import WeakPasswordConfirmationDialog from './WeakPasswordConfirmationDialog'
import { getPasswordStrength, isVaultPasswordTooLong } from '../utils/passwordStrength'
import { useVaultToast } from './useVaultToast'
import {
  ENTRY_VERSION,
  encryptVaultEmail,
  encryptVaultPassword,
} from '../crypto/vaultCrypto'
import { useVault } from './useVault'

const UpdateVaultPasswordDialog = ({ entry, onClose, onUpdated }) => {
  const navigate = useNavigate()
  const { clearAuthenticatedUser, user } = useAuth()
  const { dek, lockVault } = useVault()
  const { showToast } = useVaultToast()
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState(entry.email || '')
  const [isEmailEnabled, setIsEmailEnabled] = useState(Boolean(entry.email))
  const [emailError, setEmailError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [showWeakPasswordWarning, setShowWeakPasswordWarning] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const passwordStrength = password ? getPasswordStrength(password) : null

  const saveChanges = async (allowWeakPassword = false) => {
    if (isSubmitting) return
    setErrorMessage('')

    if (password && isVaultPasswordTooLong(password)) {
      setPasswordError('That password is too long.')
      return
    }

    const nextEmail = isEmailEnabled ? email.trim() : ''
    if (nextEmail && (!isValidEmail(nextEmail) || nextEmail.length > 254)) {
      setEmailError('Enter a valid sign-in email.')
      return
    }

    const emailChanged = nextEmail !== (entry.email || '')
    if (!password && !emailChanged) {
      setErrorMessage('Enter a new password or change the email.')
      return
    }

    if (passwordStrength === 'weak' && !allowWeakPassword) {
      setShowWeakPasswordWarning(true)
      return
    }

    setEmailError('')
    setPasswordError('')
    setErrorMessage('')
    setShowWeakPasswordWarning(false)
    setIsSubmitting(true)

    try {
      // Send only what changed. The saved password is never decrypted here.
      const details = { cryptoVersion: ENTRY_VERSION }
      if (password) {
        Object.assign(details, await encryptVaultPassword(user.id, entry.id, password, dek))
      }
      if (emailChanged) {
        Object.assign(details, await encryptVaultEmail(user.id, entry.id, nextEmail, dek))
      }
      const result = await updateVaultEntry(entry.id, details)
      onUpdated({ entry: result.data, email: nextEmail })
    } catch (error) {
      if (error instanceof AuthApiError && error.status === 401) {
        await lockVault()
        clearAuthenticatedUser()
        navigate('/login', { replace: true })
        return
      }

      const message = getAuthErrorMessage(
        error,
        'We could not update this password. Please try again.',
        { 404: 'This saved password is no longer available.' }
      )
      setErrorMessage(message)
      showToast(message, 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    saveChanges()
  }

  const handleSaveWeakPassword = (event) => {
    event.preventDefault()
    saveChanges(true)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-neutral-950/50 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-vault-password-title"
        className="my-auto w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-5 shadow-xl sm:p-7"
      >
        <header className="flex items-start justify-between gap-4">
          <div>
            <h2 id="update-vault-password-title" className="text-xl font-semibold text-neutral-950 font-space">
              Update saved password
            </h2>
            <p className="mt-2 text-sm leading-6 text-neutral-600 font-space">
              Update the saved details for <span className="font-medium text-neutral-900">{entry.website}</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-100"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <form className="mt-6 space-y-4" onSubmit={handleSubmit} noValidate>
          <div>
            <button
              type="button"
              aria-expanded={isEmailEnabled}
              onClick={() => {
                setIsEmailEnabled((enabled) => !enabled)
                // Turning the field back on restores the saved email instead of blanking it.
                setEmail(isEmailEnabled ? '' : entry.email || '')
                setEmailError('')
              }}
              disabled={isSubmitting}
              className="mb-2 inline-flex min-h-9 items-center gap-2 rounded-lg text-sm font-medium text-neutral-700 hover:text-neutral-950 disabled:opacity-60"
            >
              {isEmailEnabled ? <Minus size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
              {isEmailEnabled ? 'Remove email' : 'Add email (optional)'}
            </button>
            <div
              aria-hidden={!isEmailEnabled}
              inert={!isEmailEnabled}
              className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
                isEmailEnabled ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
              }`}
            >
              <div className="min-h-0 overflow-hidden">
                <label htmlFor="updated-vault-email" className="mb-2 block text-sm font-medium text-neutral-800">
                  Email
                </label>
                <div className="relative">
                  <Mail size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
                  <input
                    id="updated-vault-email"
                    type="email"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck="false"
                    disabled={!isEmailEnabled || isSubmitting}
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value)
                      setEmailError('')
                      setErrorMessage('')
                    }}
                    aria-invalid={Boolean(emailError)}
                    aria-describedby={emailError ? 'updated-vault-email-error' : undefined}
                    maxLength={254}
                    placeholder="you@example.com"
                    className="min-h-12 w-full rounded-xl border border-neutral-300 bg-white pl-10 pr-4 text-sm outline-none focus:border-neutral-950 focus:ring-2 focus:ring-neutral-950/10"
                  />
                </div>
                {emailError && (
                  <p id="updated-vault-email-error" role="alert" className="mt-2 text-sm text-red-700">{emailError}</p>
                )}
              </div>
            </div>
          </div>

          <PasswordField
            id="updated-vault-password"
            label="New password (optional)"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              setPasswordError('')
              setErrorMessage('')
              setShowWeakPasswordWarning(false)
            }}
            placeholder="Leave empty to keep the current password"
            autoComplete="new-password"
            maxLength={4096}
            error={passwordError}
          />
          <PasswordStrengthMeter password={password} />
          {errorMessage && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {errorMessage}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end font-space">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-xl border border-neutral-300 px-4 text-sm font-semibold text-neutral-800 hover:bg-neutral-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || showWeakPasswordWarning}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white hover:bg-neutral-700 disabled:opacity-60"
            >
              {isSubmitting && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
              {isSubmitting ? 'Saving changes...' : 'Save changes'}
            </button>
          </div>
        </form>
        {showWeakPasswordWarning && passwordStrength === 'weak' && (
          <WeakPasswordConfirmationDialog
            onCancel={() => setShowWeakPasswordWarning(false)}
            onConfirm={handleSaveWeakPassword}
            isSubmitting={isSubmitting}
          />
        )}
      </section>
    </div>
  )
}

export default UpdateVaultPasswordDialog
