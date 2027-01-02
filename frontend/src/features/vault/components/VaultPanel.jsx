import { LogOut, LoaderCircle } from 'lucide-react'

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
  overlay,
}) => (
  <main className="flex min-h-screen items-center justify-center bg-neutral-50 px-4 py-10">
    <section className="w-full max-w-lg rounded-3xl border border-neutral-200 bg-white p-6 font-jakarta shadow-sm sm:p-9">
      <h1 className="font-space text-2xl font-semibold tracking-tight text-neutral-950">{title}</h1>
      <p className="mt-2 font-sans text-sm leading-6 text-neutral-700">{description}</p>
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
    {overlay}
  </main>
)

export default VaultPanel
