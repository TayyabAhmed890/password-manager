import { Check, Circle } from 'lucide-react'
import {
  getPasswordStrengthLevel,
  getPasswordStrengthRequirements,
} from '../utils/passwordStrength'

const PasswordStrengthMeter = ({ password }) => {
  if (!password) return null

  const requirements = getPasswordStrengthRequirements(password)
  const metCount = requirements.filter((requirement) => requirement.met).length
  const strengthLevel = getPasswordStrengthLevel(password)
  const isUnderMinimumLength = Array.from(password).length < 8
  const strengthLabelColor = strengthLevel === 'strong'
    ? 'text-green-700'
    : 'text-amber-700'

  return (
    <div className="mt-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-neutral-700">Password strength</span>
        <span className={`text-xs font-semibold ${strengthLabelColor}`}>
          {strengthLevel === 'strong'
            ? 'Strong'
            : `${isUnderMinimumLength || strengthLevel === 'weak' ? 'Weak' : 'Medium'} · ${metCount}/4`}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Password strength"
        aria-valuemin={0}
        aria-valuemax={requirements.length}
        aria-valuenow={metCount}
        aria-valuetext={`${metCount} of ${requirements.length} requirements met; ${
          isUnderMinimumLength ? 'weak' : strengthLevel
        }`}
        className="mt-2 flex gap-1"
      >
        {requirements.map(({ label, met }) => (
          <span
            key={label}
            aria-hidden="true"
            className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ease-out motion-reduce:transition-none ${
              met ? 'bg-green-600' : 'bg-neutral-200'
            }`}
          />
        ))}
      </div>
      <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
        {requirements.map(({ label, met }) => (
          <li
            key={label}
            className={`flex items-center gap-1.5 text-xs ${met ? 'text-emerald-700' : 'text-neutral-500'}`}
          >
            {met
              ? <Check size={13} className="shrink-0" aria-hidden="true" />
              : <Circle size={11} className="shrink-0" aria-hidden="true" />}
            {label}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default PasswordStrengthMeter
