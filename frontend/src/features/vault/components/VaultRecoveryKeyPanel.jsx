import { Check, Copy, Download } from 'lucide-react'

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

export default VaultRecoveryKeyPanel
