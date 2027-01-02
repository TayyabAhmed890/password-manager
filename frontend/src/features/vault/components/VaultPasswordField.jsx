import { Eye, EyeOff } from 'lucide-react'

export const vaultInputClass = 'min-h-12 w-full rounded-xl border border-neutral-300 bg-white px-4 font-jakarta text-sm outline-none focus:border-neutral-950 focus:ring-2 focus:ring-neutral-950/10'

const VaultPasswordField = ({
  id,
  label,
  value,
  onChange,
  isVisible,
  onToggleVisibility,
  ...inputProps
}) => (
  <div>
    <label htmlFor={id} className="block font-jakarta text-sm font-medium text-neutral-800">{label}</label>
    <div className="relative mt-2">
      <input
        {...inputProps}
        id={id}
        type={isVisible ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${vaultInputClass} pr-12`}
      />
      <button
        type="button"
        onClick={onToggleVisibility}
        aria-label={`${isVisible ? 'Hide' : 'Show'} ${label.toLocaleLowerCase()}`}
        aria-pressed={isVisible}
        className="absolute inset-y-0 right-1 inline-flex w-10 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:text-neutral-950 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-950"
      >
        {isVisible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
      </button>
    </div>
  </div>
)

export default VaultPasswordField
