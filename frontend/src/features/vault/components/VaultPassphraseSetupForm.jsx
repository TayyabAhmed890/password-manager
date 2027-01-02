import PassphraseGuidanceDialog from './PassphraseGuidanceDialog'
import VaultPanel from './VaultPanel'
import VaultPasswordField from './VaultPasswordField'

const VaultPassphraseSetupForm = ({
  passphrase,
  onPassphraseChange,
  confirmation,
  onConfirmationChange,
  isPassphraseVisible,
  isConfirmationVisible,
  onTogglePassphraseVisibility,
  onToggleConfirmationVisibility,
  showGuidance,
  onAcknowledgeGuidance,
  error,
  isWorking,
  isLoggingOut,
  onLogout,
  onSubmit,
}) => (
  <VaultPanel
    title="Set your vault passphrase"
    description="Choose a passphrase you can remember. You will use it to unlock this vault."
    error={error}
    isWorking={isWorking}
    isLoggingOut={isLoggingOut}
    onLogout={onLogout}
    onSubmit={onSubmit}
    buttonText="Generate recovery key"
    overlay={showGuidance && (
      <PassphraseGuidanceDialog onAcknowledge={onAcknowledgeGuidance} />
    )}
  >
    <VaultPasswordField
      id="vault-passphrase"
      label="Vault passphrase"
      value={passphrase}
      onChange={onPassphraseChange}
      isVisible={isPassphraseVisible}
      onToggleVisibility={onTogglePassphraseVisibility}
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
      onChange={onConfirmationChange}
      isVisible={isConfirmationVisible}
      onToggleVisibility={onToggleConfirmationVisibility}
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

export default VaultPassphraseSetupForm
