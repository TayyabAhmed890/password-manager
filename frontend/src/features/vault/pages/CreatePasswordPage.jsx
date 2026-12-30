import { useEffect, useState } from 'react'
import { ArrowLeft, Globe2, LoaderCircle, Mail, Minus, Plus } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import PasswordField from '../../auth/components/PasswordField'
import { AuthApiError, getAuthErrorMessage } from '../../auth/api/authApi'
import { isValidEmail } from '../../auth/utils/authValidation'
import { createVaultEntry, getVaultEntries } from '../api/vaultApi'
import { createVaultEntryId, encryptVaultEntry } from '../crypto/vaultCrypto'
import { getPasswordStrength, isVaultPasswordTooLong } from '../utils/passwordStrength'
import PasswordStrengthMeter from '../components/PasswordStrengthMeter'
import WeakPasswordConfirmationDialog from '../components/WeakPasswordConfirmationDialog'
import { useAuth } from '../../../app/useAuth'
import { useVaultToast } from '../components/useVaultToast'
import { useVault } from '../components/useVault'

// Owns its own timers: typing must not re-render the whole form on every letter.
const TypedWord = () => {
  const [typedHeadingWord, setTypedHeadingWord] = useState('secret')
  const [isHeadingWordPaused, setIsHeadingWordPaused] = useState(true)

  useEffect(() => {
    const words = ['secret', 'password']
    let wordIndex = 0
    let characterIndex = words[0].length
    let isDeleting = true
    let timeout

    const animateWord = () => {
      if (isDeleting) {
        setIsHeadingWordPaused(false)
        characterIndex -= 1
        setTypedHeadingWord(words[wordIndex].slice(0, characterIndex))

        if (characterIndex === 0) {
          isDeleting = false
          wordIndex = (wordIndex + 1) % words.length
        }

        timeout = window.setTimeout(animateWord, 70)
        return
      }

      const nextWord = words[wordIndex]
      characterIndex += 1
      setTypedHeadingWord(nextWord.slice(0, characterIndex))

      if (characterIndex === nextWord.length) {
        setIsHeadingWordPaused(true)
        isDeleting = true
        timeout = window.setTimeout(animateWord, 2500)
        return
      }

      timeout = window.setTimeout(animateWord, 120)
    }

    timeout = window.setTimeout(animateWord, 3500)

    return () => {
      window.clearTimeout(timeout)
    }
  }, [])

  return (
    <span aria-hidden="true">
      {typedHeadingWord}
      <span
        className={`ml-px inline-block h-[0.8em] border-r-2 border-current align-[-0.06em] ${
          isHeadingWordPaused ? 'typewriter-cursor-blink' : ''
        }`}
      />
    </span>
  )
}

const CreatePasswordPage = () => {
  const navigate = useNavigate()
  const { clearAuthenticatedUser, user } = useAuth()
  const { dek, lockVault } = useVault()
  const { showToast } = useVaultToast()
  const [website, setWebsite] = useState('')
  const [email, setEmail] = useState('')
  const [isEmailEnabled, setIsEmailEnabled] = useState(false)
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isVaultUsageLoading, setIsVaultUsageLoading] = useState(true)
  const [vaultCount, setVaultCount] = useState(null)
  const [maxEntries, setMaxEntries] = useState(10)
  const [showWeakPasswordWarning, setShowWeakPasswordWarning] = useState(false)
  const passwordStrength = password ? getPasswordStrength(password) : null

  useEffect(() => {
    let active = true
    getVaultEntries()
      .then((result) => {
        if (!active) return
        setVaultCount(result.count ?? result.data.length)
        setMaxEntries(result.limit ?? 10)
      })
      .catch(async (error) => {
        if (!active) return
        if (error instanceof AuthApiError && error.status === 401) {
          await lockVault()
          clearAuthenticatedUser()
          navigate('/login', { replace: true })
          return
        }
        setErrorMessage('We could not check your vault limit. It will still be enforced when you save.')
      })
      .finally(() => {
        if (active) setIsVaultUsageLoading(false)
      })

    return () => {
      active = false
    }
  }, [clearAuthenticatedUser, lockVault, navigate, user.id])

  const savePassword = async (allowWeakPassword = false) => {
    if (isSubmitting) return

    const errors = {}
    if (!website.trim()) {
      errors.website = 'Enter a name for this entry.'
    } else if (website.trim().length > 255) {
      errors.website = 'That name is too long.'
    }

    if (isEmailEnabled && email.trim() && (!isValidEmail(email.trim()) || email.trim().length > 254)) {
      errors.email = 'Enter a valid sign-in email.'
    }

    if (!password) errors.password = 'Enter the password you want to save.'
    else if (isVaultPasswordTooLong(password)) errors.password = 'That password is too long.'

    setFieldErrors(errors)
    setErrorMessage('')
    if (Object.keys(errors).length) return

    if (vaultCount !== null && vaultCount >= maxEntries) {
      setErrorMessage('Your vault is full. Delete a saved password before adding another.')
      return
    }

    if (passwordStrength === 'weak' && !allowWeakPassword) {
      setShowWeakPasswordWarning(true)
      return
    }

    setShowWeakPasswordWarning(false)
    setIsSubmitting(true)
    try {
      const id = createVaultEntryId()
      const encrypted = await encryptVaultEntry(
        user.id,
        id,
        {
          ...(isEmailEnabled && email.trim() ? { email: email.trim() } : {}),
          password,
        },
        dek
      )
      await createVaultEntry({
        id,
        website: website.trim(),
        ...encrypted,
      })
      navigate('/passwords', {
        replace: true,
        state: { notice: 'Password saved to your vault.' },
      })
    } catch (error) {
      if (error instanceof AuthApiError && error.status === 401) {
        await lockVault()
        clearAuthenticatedUser()
        navigate('/login', { replace: true })
        return
      }

      if (error instanceof AuthApiError && error.code === 'VAULT_LIMIT_REACHED') {
        setVaultCount(maxEntries)
        const message = 'Your vault is full. Delete a saved password before adding another.'
        setErrorMessage(message)
        showToast(message, 'error')
        return
      }

      const message = getAuthErrorMessage(
        error,
        'We could not save this password. Please try again.',
        { 400: 'Check the entry details and try again.' }
      )
      setErrorMessage(message)
      showToast(message, 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    savePassword()
  }

  const handleSaveWeakPassword = (event) => {
    event.preventDefault()
    savePassword(true)
  }

  return (
    <div className="mx-auto max-w-2xl font-jakarta">
      <Link
        to="/passwords"
        className="inline-flex min-h-9 items-center gap-2 text-sm font-medium text-neutral-600 hover:text-neutral-950"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Back to vault
      </Link>

      <div className="mt-5">
        <h1
          aria-label="Add a password or secret"
          className="mt-1 text-3xl font-semibold tracking-[-0.04em] font-space text-neutral-950 sm:text-4xl"
        >
          Add a{' '}
          <TypedWord />
        </h1>
      </div>

      <form
        className="mt-7 space-y-5 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-7"
        onSubmit={handleSubmit}
        noValidate
      >
        {isVaultUsageLoading ? (
          <div
            className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3"
            role="status"
            aria-label="Loading vault usage"
          >
            <span className="sr-only">Loading vault usage</span>
            <span aria-hidden="true" className="block h-4 w-36 animate-pulse rounded bg-neutral-200" />
          </div>
        ) : vaultCount !== null ? (
          <p className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
            Vault usage: <span className="font-semibold">{vaultCount}/{maxEntries}</span>
          </p>
        ) : null}

        {vaultCount !== null && vaultCount >= maxEntries && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-5 text-amber-900">
            Your vault is full. Delete a saved password before adding another.
            <Link to="/passwords" className="ml-1 font-semibold underline underline-offset-2">
              Go to your vault
            </Link>
          </div>
        )}

        <div className='font-jakarta'>
          <label htmlFor="vault-website" className="mb-2 block text-sm font-medium text-neutral-800">
            Name
          </label>
          <div className="relative">
            <Globe2 size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
            <input
              id="vault-website"
              name="website"
              type="text"
              autoComplete="url"
              required
              placeholder="e.g. GitHub or Wi-Fi password"
              value={website}
              onChange={(event) => {
                setWebsite(event.target.value)
                setFieldErrors((errors) => ({ ...errors, website: '' }))
                setErrorMessage('')
              }}
              maxLength={255}
              aria-invalid={Boolean(fieldErrors.website)}
              aria-describedby={fieldErrors.website ? 'vault-website-error' : undefined}
              className="min-h-12 w-full rounded-xl border border-neutral-300 bg-white pl-10 pr-4 text-sm outline-none focus:border-neutral-950 focus:ring-2 focus:ring-neutral-950/10"
            />
          </div>
          {fieldErrors.website && (
            <p id="vault-website-error" role="alert" className="mt-2 text-sm text-red-700">{fieldErrors.website}</p>
          )}
        </div>

        <div>
          <button
            type="button"
            aria-expanded={isEmailEnabled}
            disabled={isSubmitting}
            onClick={() => {
              setIsEmailEnabled((enabled) => !enabled)
              setEmail('')
              setFieldErrors((errors) => ({ ...errors, email: '' }))
              setErrorMessage('')
            }}
            className="mb-2 inline-flex min-h-9 items-center gap-2 rounded-lg text-sm font-medium text-neutral-700 hover:text-neutral-950 disabled:cursor-not-allowed disabled:opacity-50"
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
              <label htmlFor="vault-email" className="mb-2 block text-sm font-medium text-neutral-800">
                Email
              </label>
              <div className="relative">
                <Mail size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
                <input
                  id="vault-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck="false"
                  disabled={!isEmailEnabled || isSubmitting}
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    setFieldErrors((errors) => ({ ...errors, email: '' }))
                    setErrorMessage('')
                  }}
                  maxLength={254}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? 'vault-email-error' : undefined}
                  className="min-h-12 w-full rounded-xl border border-neutral-300 bg-white pl-10 pr-4 text-sm outline-none focus:border-neutral-950 focus:ring-2 focus:ring-neutral-950/10"
                />
              </div>
              {fieldErrors.email && (
                <p id="vault-email-error" role="alert" className="mt-2 text-sm text-red-700">{fieldErrors.email}</p>
              )}
            </div>
          </div>
        </div>

        <PasswordField
          id="vault-password"
          label="Password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
            setFieldErrors((errors) => ({ ...errors, password: '' }))
            setErrorMessage('')
            setShowWeakPasswordWarning(false)
          }}
          placeholder="Enter a password or secret value"
          autoComplete="new-password"
          maxLength={4096}
          error={fieldErrors.password}
        />
        <PasswordStrengthMeter password={password} />

        <p className="font-sans rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-xs leading-5 text-neutral-600">
          Your password is encrypted in your browser before it is sent to the server.
        </p>

        {errorMessage && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {errorMessage}
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Link
            to="/passwords"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-neutral-300 px-4 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={isSubmitting || showWeakPasswordWarning || (vaultCount !== null && vaultCount >= maxEntries)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white hover:bg-neutral-700 disabled:opacity-60"
          >
            {isSubmitting && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
            {isSubmitting ? 'Saving password...' : vaultCount !== null && vaultCount >= maxEntries ? 'Vault full' : 'Save password'}
          </button>
        </div>
        {isSubmitting && <p className="sr-only" role="status">Saving this password</p>}
      </form>
      {showWeakPasswordWarning && passwordStrength === 'weak' && (
        <WeakPasswordConfirmationDialog
          onCancel={() => setShowWeakPasswordWarning(false)}
          onConfirm={handleSaveWeakPassword}
          isSubmitting={isSubmitting}
        />
      )}
    </div>
  )
}

export default CreatePasswordPage
