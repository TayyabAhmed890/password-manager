import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getPasswordStrength,
  getPasswordStrengthLevel,
  isWeakPassword,
  isVaultPasswordTooLong,
} from '../src/features/vault/utils/passwordStrength.js'

test('password strength requires length, uppercase, number, and special character', () => {
  assert.equal(getPasswordStrength('shortA'), 'weak')
  assert.equal(getPasswordStrength('lowercaseonly'), 'weak')
  assert.equal(getPasswordStrength('Password1!'), 'strong')
  assert.equal(getPasswordStrength('Password!'), 'weak')
  assert.equal(getPasswordStrength('Password1'), 'weak')
  assert.equal(getPasswordStrength('password1!'), 'weak')
  assert.equal(getPasswordStrength('  Pass1! '), 'strong')
  assert.equal(getPasswordStrength('🧡🧡🧡🧡🧡🧡A1!'), 'strong')
})

test('strength meter progresses from weak to medium to strong', () => {
  assert.equal(getPasswordStrengthLevel('lowercasepassword'), 'weak')
  assert.equal(getPasswordStrengthLevel('lowercasepassword1'), 'medium')
  assert.equal(getPasswordStrengthLevel('Password1!'), 'strong')
  assert.equal(getPasswordStrengthLevel('A1!'), 'medium')
  assert.equal(getPasswordStrengthLevel('A1!abcd'), 'medium')
  assert.equal(getPasswordStrengthLevel('Abcdefgh'), 'medium')
  assert.equal(getPasswordStrengthLevel('A1!abcde'), 'strong')
  assert.equal(getPasswordStrength('A1!abcd'), 'weak')
})

test('weak-password guidance applies only to weak passwords', () => {
  assert.equal(isWeakPassword('lowercasepassword'), true)
  assert.equal(isWeakPassword('lowercasepassword1'), false)
  assert.equal(isWeakPassword('A1!'), true)
  assert.equal(isWeakPassword('Password1!'), false)
})

test('vault password size limit accounts for UTF-8 bytes and code units', () => {
  assert.equal(isVaultPasswordTooLong('あ'.repeat(2730)), false)
  assert.equal(isVaultPasswordTooLong('あ'.repeat(2731)), true)
  assert.equal(isVaultPasswordTooLong('😀'.repeat(2048)), false)
  assert.equal(isVaultPasswordTooLong('😀'.repeat(2049)), true)
})
