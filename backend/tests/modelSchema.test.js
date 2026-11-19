const assert = require("assert");
const mongoose = require("mongoose");
const User = require("../src/models/user.model");
const Password = require("../src/models/store.model");
const VaultKey = require("../src/models/vaultKey.model");

async function runTests() {
  console.log("Starting Phase 1C Model Schema Casing Tests...\n");
  let passedCount = 0;

  // 1. Verify User model name in Mongoose registry
  assert.strictEqual(User.modelName, "user", "User model should be registered as 'user'");
  console.log("✔ Test 1 Passed: User model is registered as 'user'.");
  passedCount++;

  const namePath = User.schema.path("name");
  assert(namePath, "User name path must exist");
  assert.strictEqual(namePath.options.maxlength, 80);
  assert.strictEqual(namePath.options.default, "");
  const vaultEntryCountPath = User.schema.path("vaultEntryCount");
  assert(vaultEntryCountPath, "User vault entry counter must exist");
  assert.strictEqual(vaultEntryCountPath.options.default, 0);
  assert.strictEqual(vaultEntryCountPath.options.min, 0);
  console.log("✔ User schema supports a bounded display name and remains compatible with existing accounts.");
  passedCount++;

  // 2. Verify store.model.js userId field schema reference
  const userIdPath = Password.schema.path("userId");
  assert(userIdPath, "userId path must exist in Password schema");
  assert.strictEqual(
    userIdPath.options.ref,
    "user",
    "Password schema userId ref must be exactly 'user' to match User modelName"
  );
  assert.strictEqual(userIdPath.options.index, undefined);
  assert(
    Password.schema.indexes().some(([index]) =>
      index.userId === 1 && index.createdAt === -1
    ),
    "Password queries should use the compound userId/createdAt index"
  );
  console.log("✔ Test 2 Passed: Password schema userId references 'user' with matching casing.");
  passedCount++;

  // 3. Verify Mongoose model registry can resolve the reference
  const referencedModel = mongoose.model(userIdPath.options.ref);
  assert.strictEqual(
    referencedModel,
    User,
    "mongoose.model('user') must resolve to the registered User model"
  );
  console.log("✔ Test 3 Passed: Mongoose successfully resolves reference to the User model without MissingSchemaError.");
  passedCount++;

  const vaultKeyUserId = VaultKey.schema.path("userId");
  assert(vaultKeyUserId, "VaultKey userId path must exist");
  assert.strictEqual(vaultKeyUserId.options.ref, "user");
  assert.strictEqual(vaultKeyUserId.options.unique, true);
  assert(VaultKey.schema.path("passphraseWrapper"));
  assert(VaultKey.schema.path("recoveryWrapper"));
  assert(VaultKey.schema.path("keyCheck"));
  assert(VaultKey.schema.path("kdf"));
  assert(VaultKey.schema.path("kdfIterations"));
  assert(VaultKey.schema.path("salt"));
  assert(VaultKey.schema.path("keyVersion"));
  assert.strictEqual(VaultKey.schema.path("dek"), undefined);
  assert.strictEqual(Password.schema.path("ciphertext").options.required, true);
  assert.strictEqual(Password.schema.path("iv").options.required, true);
  assert.strictEqual(Password.schema.path("cryptoVersion").options.default, 2);
  for (const plaintextField of ["email", "password", "passwordStrength", "passwordLength", "encryptedPassword"]) {
    assert.strictEqual(Password.schema.path(plaintextField), undefined);
  }
  console.log("✔ Test 4 Passed: Vault schemas persist only wrapped keys and client-encrypted entry payloads.");
  passedCount++;

  console.log(`\nAll ${passedCount} Phase 1C model schema tests completed successfully!`);
  process.exit(0);
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
