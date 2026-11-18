const assert = require("node:assert/strict");
const test = require("node:test");
const { getPasswordStrength } = require("../src/utils/passwordStrength");

test("password strength requires length, uppercase, number, and special character", () => {
  assert.equal(getPasswordStrength("shortA"), "weak");
  assert.equal(getPasswordStrength("lowercaseonly"), "weak");
  assert.equal(getPasswordStrength("Password1!"), "strong");
  assert.equal(getPasswordStrength("Password!"), "weak");
  assert.equal(getPasswordStrength("Password1"), "weak");
  assert.equal(getPasswordStrength("password1!"), "weak");
  assert.equal(getPasswordStrength("  Pass1! "), "strong");
  assert.equal(getPasswordStrength("🧡🧡🧡🧡🧡🧡A1!"), "strong");
});
