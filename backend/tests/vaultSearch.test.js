const assert = require("assert");
const { encrypt } = require("../src/utils/encryption");
const Password = require("../src/models/store.model");

const dek = Buffer.alloc(32, 9);
const vaultKeyPath = require.resolve("../src/utils/userVaultKey");
require.cache[vaultKeyPath] = {
  exports: async () => Buffer.from(dek),
};

const vaultCachePath = require.resolve("../src/utils/vaultCache");
require.cache[vaultCachePath] = {
  exports: {
    cachePassword: async () => {},
    cacheVaultList: async () => {},
    getCachedPassword: async () => null,
    getCachedVaultList: async () => null,
    invalidateVaultCache: async () => {},
  },
};

const { getPasswords } = require("../src/controllers/store.controllers");

const createContext = (search) => {
  let statusCode = 200;
  let body;
  const req = {
    user: { id: "user-1" },
    query: search === undefined ? {} : { search },
  };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  return { req, res, getStatus: () => statusCode, getBody: () => body };
};

async function runTests() {
  let requestedUserId;
  let metadataEntries = [
    { _id: "1", website: "Example.com", email: "Alice@example.com", passwordStrength: "weak", passwordStrengthVersion: 2, passwordLength: 12 },
    { _id: "2", website: "other.test", email: "bob@example.com", passwordStrength: "strong", passwordStrengthVersion: 2, passwordLength: 8 },
  ];
  let encryptedEntries = [];
  let migratedStrengths = [];
  Password.find = (filter) => {
    requestedUserId = filter.userId;
    const isStrengthLookup = Boolean(filter._id);
    let selectedFields = "";
    return {
      select(fields) {
        selectedFields = fields;
        return this;
      },
      sort() {
        return this;
      },
      lean: async () => {
        if (!isStrengthLookup) return metadataEntries;
        if (selectedFields.includes("passwordStrengthVersion")) {
          return metadataEntries;
        }
        return encryptedEntries;
      },
    };
  };
  Password.bulkWrite = async (updates) => {
    migratedStrengths = updates.map(({ updateOne }) => updateOne.update.$set.passwordStrength);
    for (const { updateOne } of updates) {
      const entry = metadataEntries.find(({ _id }) => _id === updateOne.filter._id);
      if (entry) Object.assign(entry, updateOne.update.$set);
    }
  };

  const matchingContext = createContext("ALICE@EXAMPLE");
  await getPasswords(matchingContext.req, matchingContext.res);
  assert.equal(matchingContext.getStatus(), 200);
  assert.equal(requestedUserId, "user-1");
  assert.equal(matchingContext.getBody().data.length, 1);
  assert.equal(matchingContext.getBody().data[0].id, "1");
  assert.equal(matchingContext.getBody().data[0].email, "Alice@example.com");
  assert.equal(matchingContext.getBody().data[0].passwordStrength, "weak");
  assert.equal(matchingContext.getBody().data[0].passwordLength, 12);
  assert.equal(matchingContext.getBody().data[0].encryptedPassword, undefined);
  assert.equal(matchingContext.getBody().data[0].password, undefined);
  assert.deepEqual(matchingContext.getBody().vault, { currentCount: 2, maxEntries: 10 });

  const legacyPassword = "Pass😀";
  const encryptedLegacy = encrypt(legacyPassword, dek);
  metadataEntries = [
    {
      _id: "3",
      website: "legacy.test",
      email: undefined,
      createdAt: new Date(),
      passwordStrength: "strong",
      passwordStrengthVersion: 1,
    },
  ];
  encryptedEntries = [{
    _id: "3",
    encryptedPassword: encryptedLegacy.encrypted,
    iv: encryptedLegacy.iv,
    authTag: encryptedLegacy.authTag,
    encryptionVersion: 1,
  }];
  const legacyContext = createContext();
  await getPasswords(legacyContext.req, legacyContext.res);
  assert.equal(legacyContext.getStatus(), 200);
  assert.equal(legacyContext.getBody().data[0].passwordStrength, "weak");
  assert.equal(legacyContext.getBody().data[0].passwordLength, Array.from(legacyPassword).length);
  assert.equal(legacyContext.getBody().data[0].passwordStrengthVersion, undefined);
  assert.equal(metadataEntries[0].passwordStrengthVersion, 2);
  assert.equal(metadataEntries[0].passwordLength, Array.from(legacyPassword).length);
  assert.deepEqual(migratedStrengths, ["weak"]);
  assert.equal(legacyContext.getBody().data[0].encryptedPassword, undefined);
  assert.equal(legacyContext.getBody().data[0].password, undefined);

  const invalidContext = createContext(["example", "other"]);
  await getPasswords(invalidContext.req, invalidContext.res);
  assert.equal(invalidContext.getStatus(), 400);

  const tooLongContext = createContext("x".repeat(101));
  await getPasswords(tooLongContext.req, tooLongContext.res);
  assert.equal(tooLongContext.getStatus(), 400);

  console.log("✔ Vault search is user-scoped, bounded, case-insensitive, and metadata-only.");
}

runTests().catch((error) => {
  console.error("Vault search test failed:", error);
  process.exitCode = 1;
});
