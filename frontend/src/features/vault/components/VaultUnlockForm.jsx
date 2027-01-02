import PassphraseGuidanceDialog from './PassphraseGuidanceDialog'
import VaultPanel from './VaultPanel'
import VaultPasswordField, { vaultInputClass } from './VaultPasswordField'

const VaultUnlockForm = ({
  unlockMethod,
  onSelectUnlockMethod,
  passphrase,
  onPassphraseChange,
  recoveryKey,
  onRecoveryKeyChange,
  newPassphrase,
  onNewPassphraseChange,
  newPassphraseConfirmation,
  onNewPassphraseConfirmationChange,
  visiblePassphrases,
  onTogglePassphraseVisibility,
  showGuidance,
  onAcknowledgeGuidance,
  error,
  storageWarning,
  isWorking,
  isLoggingOut,
  onLogout,
  onSubmit,
}) => (
  <VaultPanel
    title="Unlock your vault"
    description="Enter your vault passphrase or recovery key to access saved entries."
    error={error || storageWarning}
    isWorking={isWorking}
    isLoggingOut={isLoggingOut}
    onLogout={onLogout}
    onSubmit={onSubmit}
    buttonText={unlockMethod === 'passphrase' ? 'Unlock vault' : 'Prepare recovery'}
    overlay={showGuidance && (
      <PassphraseGuidanceDialog onAcknowledge={onAcknowledgeGuidance} />
    )}
  >
    <div className="flex rounded-xl bg-neutral-100 p-1 text-sm">
      <button
        type="button"
        onClick={() => onSelectUnlockMethod('passphrase')}
        aria-pressed={unlockMethod === 'passphrase'}
        className={`min-h-9 flex-1 rounded-lg px-3 ${unlockMethod === 'passphrase' ? 'bg-white font-semibold shadow-sm' : 'text-neutral-600'}`}
      >
        Passphrase
      </button>
      <button
        type="button"
        onClick={() => onSelectUnlockMethod('recovery')}
        aria-pressed={unlockMethod === 'recovery'}
        className={`min-h-9 flex-1 rounded-lg px-3 ${unlockMethod === 'recovery' ? 'bg-white font-semibold shadow-sm' : 'text-neutral-600'}`}
      >
        Recovery key
      </button>
    </div>
    {unlockMethod === 'passphrase' ? (
      <VaultPasswordField
        id="unlock-vault-passphrase"
        label="Vault passphrase"
        value={passphrase}
        onChange={onPassphraseChange}
        isVisible={Boolean(visiblePassphrases.unlock)}
        onToggleVisibility={() => onTogglePassphraseVisibility('unlock')}
        autoComplete="current-password"
        maxLength={128}
        required
      />
    ) : (
      <>
        <label className="block text-sm font-medium text-neutral-800">
          Vault recovery key
          <input
            autoComplete="off"
            autoCapitalize="none"
            spellCheck="false"
            type="text"
            value={recoveryKey}
            onChange={(event) => onRecoveryKeyChange(event.target.value)}
            required
            className={`${vaultInputClass} mt-2 font-mono`}
          />
        </label>
        <VaultPasswordField
          id="new-vault-passphrase"
          label="New vault passphrase"
          value={newPassphrase}
          onChange={onNewPassphraseChange}
          isVisible={Boolean(visiblePassphrases.newPassphrase)}
          onToggleVisibility={() => onTogglePassphraseVisibility('newPassphrase')}
          autoComplete="new-password"
          minLength={14}
          maxLength={128}
          required
        />
        <VaultPasswordField
          id="new-vault-passphrase-confirmation"
          label="Confirm new vault passphrase"
          value={newPassphraseConfirmation}
          onChange={onNewPassphraseConfirmationChange}
          isVisible={Boolean(visiblePassphrases.newPassphraseConfirmation)}
          onToggleVisibility={() => onTogglePassphraseVisibility('newPassphraseConfirmation')}
          autoComplete="new-password"
          minLength={14}
          maxLength={128}
          required
        />
      </>
    )}
  </VaultPanel>
)

export default VaultUnlockForm
