import { useEffect, useRef } from 'react'
import { AlertTriangle, X } from 'lucide-react'

const WeakPasswordConfirmationDialog = ({ onCancel, onConfirm, isSubmitting = false }) => {
  const dialogRef = useRef(null)
  const cancelButtonRef = useRef(null)
  const callbacksRef = useRef({ onCancel, isSubmitting })

  useEffect(() => {
    callbacksRef.current = { onCancel, isSubmitting }
  }, [onCancel, isSubmitting])

  useEffect(() => {
    const previousFocus = document.activeElement
    cancelButtonRef.current?.focus()

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !callbacksRef.current.isSubmitting) {
        callbacksRef.current.onCancel()
        return
      }

      if (event.key !== 'Tab') return
      const buttons = dialogRef.current?.querySelectorAll('button:not(:disabled)')
      if (!buttons?.length) return

      const firstButton = buttons[0]
      const lastButton = buttons[buttons.length - 1]
      if (event.shiftKey && document.activeElement === firstButton) {
        event.preventDefault()
        lastButton.focus()
      } else if (!event.shiftKey && document.activeElement === lastButton) {
        event.preventDefault()
        firstButton.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (previousFocus instanceof HTMLElement) previousFocus.focus()
    }
  }, [])

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-70 flex items-center justify-center bg-neutral-950/55 p-4 backdrop-blur-xs"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onCancel()
      }}
    >
      <section
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="weak-password-dialog-title"
        aria-describedby="weak-password-dialog-description"
        className="w-full max-w-sm rounded-2xl border border-amber-200 bg-white p-5 text-neutral-900 shadow-2xl sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-700">
            <AlertTriangle size={19} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="weak-password-dialog-title" className="text-lg font-semibold text-neutral-950">
              This password is weak
            </h2>
            
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            aria-label="Close warning"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-50"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>
        <p className="font-sans mt-4 text-sm leading-5 text-neutral-600">
          You can improve it now or save it anyway and change it later.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-neutral-300 px-4 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50"
          >
            Edit password
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Saving…' : 'Save anyway'}
          </button>
        </div>
      </section>
    </div>
  )
}

export default WeakPasswordConfirmationDialog
