import { useEffect, useRef } from 'react'

const PassphraseGuidanceDialog = ({ onAcknowledge }) => {
  const dialogRef = useRef(null)
  const acknowledgeButtonRef = useRef(null)

  useEffect(() => {
    const previousFocus = document.activeElement
    acknowledgeButtonRef.current?.focus()

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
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
    <div className="fixed inset-0 z-70 flex items-center justify-center overflow-y-auto bg-neutral-950/55 p-4 backdrop-blur-xs">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="passphrase-guidance-title"
        aria-describedby="passphrase-guidance-description"
        className="my-auto w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-5 font-jakarta text-neutral-900 shadow-2xl sm:p-6"
      >
        <h2 id="passphrase-guidance-title" className="font-space text-lg font-bold text-neutral-950">
          Before you choose your passphrase
        </h2>
        <p id="passphrase-guidance-description" className="mt-3 text-sm leading-6 text-neutral-600">
          Your passphrase protects your vault. If you forget it and lose your recovery key, your saved passwords cannot be recovered.
        </p>
        <ul className="mt-4 list-outside list-disc space-y-2 pl-5 text-sm leading-6 text-neutral-700">
          <li>Use 14 to 128 characters. Four to six random, unrelated words can be easier to remember.</li>
          <li>Do not use your name, birthday, a famous quote, or a password from another account.</li>
          <li>Capital letters, numbers, and symbols are optional.</li>
          <li>Passphrases are case-sensitive. Spaces count, so avoid accidental spaces.</li>
          <li>Keep your vault recovery key somewhere safe too.</li>
        </ul>
        <button
          ref={acknowledgeButtonRef}
          type="button"
          onClick={onAcknowledge}
          className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-neutral-950 px-4 font-jakarta text-sm font-semibold text-white transition hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950"
        >
          I’ve read this
        </button>
      </section>
    </div>
  )
}

export default PassphraseGuidanceDialog
