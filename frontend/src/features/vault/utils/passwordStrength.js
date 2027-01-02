const UPPERCASE_PATTERN = /\p{Lu}/u
const NUMBER_PATTERN = /\p{N}/u
const SPECIAL_CHARACTER_PATTERN = /[\p{P}\p{S}]/u
export const MAX_VAULT_PASSWORD_LENGTH = 4096
export const MAX_VAULT_PASSWORD_BYTES = 8192

export const isVaultPasswordTooLong = (password) =>
  password.length > MAX_VAULT_PASSWORD_LENGTH ||
  new TextEncoder().encode(password).length > MAX_VAULT_PASSWORD_BYTES

export const getPasswordStrength = (password) =>
  Array.from(password).length >= 8 &&
  UPPERCASE_PATTERN.test(password) &&
  NUMBER_PATTERN.test(password) &&
  SPECIAL_CHARACTER_PATTERN.test(password)
    ? 'strong'
    : 'weak'

export const getPasswordStrengthLevel = (password) => {
  const metCount = getPasswordStrengthRequirements(password)
    .filter((requirement) => requirement.met)
    .length

  if (metCount === 4) return 'strong'
  return metCount >= 2 ? 'medium' : 'weak'
}

export const isWeakPassword = (password) =>
  Array.from(password).length < 8 || getPasswordStrengthLevel(password) === 'weak'

export const getPasswordStrengthRequirements = (password) => [
  { label: '8+ characters', met: Array.from(password).length >= 8 },
  { label: 'Uppercase letter', met: UPPERCASE_PATTERN.test(password) },
  { label: 'Number', met: NUMBER_PATTERN.test(password) },
  { label: 'Special character', met: SPECIAL_CHARACTER_PATTERN.test(password) },
]
