const UPPERCASE_PATTERN = /\p{Lu}/u;
const NUMBER_PATTERN = /\p{N}/u;
const SPECIAL_CHARACTER_PATTERN = /[\p{P}\p{S}]/u;
const PASSWORD_STRENGTH_VERSION = 2;

const getPasswordStrength = (password) =>
  Array.from(password).length >= 8 &&
  UPPERCASE_PATTERN.test(password) &&
  NUMBER_PATTERN.test(password) &&
  SPECIAL_CHARACTER_PATTERN.test(password)
    ? "strong"
    : "weak";

module.exports = { getPasswordStrength, PASSWORD_STRENGTH_VERSION };
