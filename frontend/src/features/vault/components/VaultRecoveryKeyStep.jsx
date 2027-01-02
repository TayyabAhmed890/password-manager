import VaultPanel from './VaultPanel'
import VaultRecoveryKeyPanel from './VaultRecoveryKeyPanel'

const VaultRecoveryKeyStep = ({
  title,
  description,
  error,
  isWorking,
  isLoggingOut,
  onLogout,
  canSubmit,
  onSubmit,
  buttonText,
  recoveryKey,
  onCopy,
  onDownload,
  actionStatus,
  onAcknowledgeChange,
  acknowledgmentText,
  helperText,
}) => (
  <VaultPanel
    title={title}
    description={description}
    error={error}
    isWorking={isWorking}
    isLoggingOut={isLoggingOut}
    onLogout={onLogout}
    canSubmit={canSubmit}
    onSubmit={onSubmit}
    buttonText={buttonText}
  >
    <VaultRecoveryKeyPanel
      vaultRecoveryKey={recoveryKey}
      onCopy={onCopy}
      onDownload={onDownload}
      actionStatus={actionStatus}
    />
    <p className="text-xs leading-5 text-amber-800">
      The download is unencrypted and contains only this vault recovery key, not your account recovery code or passphrase. Store it privately offline.
    </p>
    <label className="flex items-start gap-3 text-sm leading-5 text-neutral-700">
      <input
        type="checkbox"
        checked={canSubmit}
        onChange={onAcknowledgeChange}
        className="mt-1 size-4 accent-neutral-950"
      />
      {acknowledgmentText}
    </label>
    <p className="text-xs leading-5 text-neutral-500">{helperText}</p>
  </VaultPanel>
)

export default VaultRecoveryKeyStep
