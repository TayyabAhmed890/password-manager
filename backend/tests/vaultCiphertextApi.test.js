const assert = require("assert");
const Password = require("../src/models/store.model");
const VaultKey = require("../src/models/vaultKey.model");
const {
  createPassword,
  createVaultKey,
  getPasswords,
  updateVaultKey,
} = require("../src/controllers/store.controllers");

const createContext = (userId, body = {}) => {
  let statusCode = 200;
  let responseBody;
  return {
    req: { user: { id: userId }, body },
    res: {
      status(code) {
        statusCode = code;
        return this;
      },
      json(payload) {
        responseBody = payload;
        return this;
      },
    },
    getStatus: () => statusCode,
    getBody: () => responseBody,
  };
};

async function runTests() {
  const userId = "670b00000000000000000001";
  let createCalled = false;
  Password.create = async () => {
    createCalled = true;
  };

  const plaintextRequest = createContext(userId, {
    id: "670b00000000000000000002",
    website: "Example",
    email: "private@example.com",
    password: "must-not-reach-server",
  });
  await createPassword(plaintextRequest.req, plaintextRequest.res);
  assert.equal(plaintextRequest.getStatus(), 400);
  assert.equal(createCalled, false);

  const invalidEnvelope = createContext(userId, {
    id: "670b00000000000000000002",
    website: "Example",
    ciphertext: "A".repeat(64),
    iv: "invalid",
    emailCiphertext: null,
    emailIv: null,
    cryptoVersion: 3,
  });
  await createPassword(invalidEnvelope.req, invalidEnvelope.res);
  assert.equal(invalidEnvelope.getStatus(), 400);
  assert.equal(createCalled, false);

  let queryFilter;
  let selectedFields;
  const encryptedEntry = {
    _id: "670b00000000000000000002",
    websiteCiphertext: "W".repeat(52),
    websiteIv: "X".repeat(16),
    ciphertext: "A".repeat(64),
    iv: "B".repeat(16),
    emailCiphertext: "H".repeat(52),
    emailIv: "I".repeat(16),
    cryptoVersion: 3,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-02T00:00:00Z"),
  };
  Password.find = (filter) => {
    queryFilter = filter;
    return {
      select(fields) {
        selectedFields = fields;
        return this;
      },
      sort() {
        return this;
      },
      lean: async () => [encryptedEntry],
    };
  };

  const listRequest = createContext(userId);
  await getPasswords(listRequest.req, listRequest.res);
  assert.equal(listRequest.getStatus(), 200);
  assert.equal(queryFilter.userId, userId);
  assert.equal(selectedFields.split(" ").includes("email"), false);
  assert.equal(selectedFields.split(" ").includes("password"), false);
  assert.deepEqual(listRequest.getBody().data[0], {
    id: encryptedEntry._id,
    website: null,
    websiteCiphertext: encryptedEntry.websiteCiphertext,
    websiteIv: encryptedEntry.websiteIv,
    ciphertext: encryptedEntry.ciphertext,
    iv: encryptedEntry.iv,
    emailCiphertext: encryptedEntry.emailCiphertext,
    emailIv: encryptedEntry.emailIv,
    cryptoVersion: 3,
    createdAt: encryptedEntry.createdAt,
    updatedAt: encryptedEntry.updatedAt,
  });

  const keyRecord = {
    formatVersion: 2,
    kdf: "PBKDF2-SHA-256",
    kdfIterations: 600000,
    salt: "A".repeat(22),
    passphraseWrapper: { ciphertext: "B".repeat(64), iv: "C".repeat(16) },
    recoveryWrapper: { ciphertext: "D".repeat(64), iv: "E".repeat(16) },
    keyCheck: { ciphertext: "F".repeat(58), iv: "G".repeat(16) },
  };
  let savedKey;
  VaultKey.create = async (record) => {
    savedKey = record;
    return { ...record, keyVersion: 1 };
  };

  const invalidKeyRequest = createContext(userId, {
    ...keyRecord,
    plaintextDek: "must-not-be-accepted",
  });
  await createVaultKey(invalidKeyRequest.req, invalidKeyRequest.res);
  assert.equal(invalidKeyRequest.getStatus(), 400);
  assert.equal(savedKey, undefined);

  const keyRequest = createContext(userId, keyRecord);
  await createVaultKey(keyRequest.req, keyRequest.res);
  assert.equal(keyRequest.getStatus(), 201);
  assert.equal(savedKey.userId, userId);
  assert.equal(keyRequest.getBody().data.wrappedDek, undefined);
  assert.equal(keyRequest.getBody().data.keyCheck.ciphertext, keyRecord.keyCheck.ciphertext);
  let keyUpdateFilter;
  let keyUpdateOptions;
  VaultKey.findOneAndUpdate = (filter, update, options) => {
    keyUpdateFilter = filter;
    keyUpdateOptions = options;
    return {
      lean: async () => ({ ...keyRecord, ...update.$set, keyVersion: 2 }),
    };
  };
  const keyUpdateRequest = createContext(userId, { ...keyRecord, keyVersion: 1 });
  await updateVaultKey(keyUpdateRequest.req, keyUpdateRequest.res);
  assert.equal(keyUpdateRequest.getStatus(), 200);
  assert.deepEqual(keyUpdateFilter, { userId, keyVersion: 1 });
  assert.equal(keyUpdateOptions.returnDocument, "after");
  assert.equal(keyUpdateRequest.getBody().data.keyVersion, 2);

  VaultKey.findOneAndUpdate = () => ({ lean: async () => null });
  const staleKeyUpdate = createContext(userId, { ...keyRecord, keyVersion: 1 });
  await updateVaultKey(staleKeyUpdate.req, staleKeyUpdate.res);
  assert.equal(staleKeyUpdate.getStatus(), 409);
  assert.equal(require("../src/controllers/store.controllers").revealPassword, undefined);

  console.log("✔ Vault API stores and returns only owner-scoped ciphertext and wrapped-key metadata.");
}

runTests().catch((error) => {
  console.error("Ciphertext-only vault API test failed:", error);
  process.exitCode = 1;
});
