const assert = require("assert");
const mongoose = require("mongoose");
const Password = require("../src/models/store.model");
const controllers = require("../src/controllers/store.controllers");
const { updatePassword } = controllers;

const createContext = (userId, id, body) => {
  let statusCode = 200;
  let responseBody;
  return {
    req: { user: { id: userId }, params: { id }, body },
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
  const ownerId = new mongoose.Types.ObjectId().toString();
  const otherUserId = new mongoose.Types.ObjectId().toString();
  const entryId = new mongoose.Types.ObjectId().toString();
  let saved = {
    _id: new mongoose.Types.ObjectId(entryId),
    userId: new mongoose.Types.ObjectId(ownerId),
    website: "example.com",
    ciphertext: "A".repeat(64),
    iv: "B".repeat(16),
    cryptoVersion: 3,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  let lastFilter;
  let lastUpdate;

  Password.findOneAndUpdate = (filter, update) => {
    lastFilter = filter;
    lastUpdate = update;
    return {
      lean: async () => {
        if (String(filter.userId) !== ownerId || String(filter._id) !== entryId) {
          return null;
        }
        saved = { ...saved, ...update.$set };
        return saved;
      },
    };
  };

  const plaintextPayload = createContext(ownerId, entryId, {
    website: "example.com",
    email: "private@example.com",
    password: "must-not-reach-server",
  });
  await updatePassword(plaintextPayload.req, plaintextPayload.res);
  assert.equal(plaintextPayload.getStatus(), 400);
  assert.equal(lastFilter, undefined);
  assert.equal(controllers.revealPassword, undefined);

  const partialCiphertext = createContext(ownerId, entryId, {
    ciphertext: "A".repeat(64),
  });
  await updatePassword(partialCiphertext.req, partialCiphertext.res);
  assert.equal(partialCiphertext.getStatus(), 400);
  assert.equal(lastFilter, undefined);

  const updatedCiphertext = createContext(ownerId, entryId, {
    websiteCiphertext: "W".repeat(52),
    websiteIv: "X".repeat(16),
    ciphertext: "C".repeat(64),
    iv: "D".repeat(16),
    cryptoVersion: 3,
  });
  await updatePassword(updatedCiphertext.req, updatedCiphertext.res);
  assert.equal(updatedCiphertext.getStatus(), 200);
  assert.equal(lastFilter.userId, ownerId);
  assert.deepEqual(lastUpdate.$set, {
    websiteCiphertext: "W".repeat(52),
    websiteIv: "X".repeat(16),
    ciphertext: "C".repeat(64),
    iv: "D".repeat(16),
    cryptoVersion: 3,
  });
  assert.equal(updatedCiphertext.getBody().data.email, undefined);

  const plainName = createContext(ownerId, entryId, { website: "Renamed" });
  await updatePassword(plainName.req, plainName.res);
  assert.equal(plainName.getStatus(), 400);

  const newName = { websiteCiphertext: "Y".repeat(52), websiteIv: "Z".repeat(16), cryptoVersion: 3 };
  const nameOnlyUpdate = createContext(ownerId, entryId, newName);
  await updatePassword(nameOnlyUpdate.req, nameOnlyUpdate.res);
  assert.equal(nameOnlyUpdate.getStatus(), 200);
  assert.deepEqual(lastUpdate.$set, newName);
  assert.deepEqual(lastUpdate.$unset, { website: 1 });

  // Email can change or be removed without touching the password.
  const removeEmail = createContext(ownerId, entryId, {
    emailCiphertext: null,
    emailIv: null,
    cryptoVersion: 3,
  });
  await updatePassword(removeEmail.req, removeEmail.res);
  assert.equal(removeEmail.getStatus(), 200);
  assert.deepEqual(lastUpdate.$set, { emailCiphertext: null, emailIv: null, cryptoVersion: 3 });

  const halfEmail = createContext(ownerId, entryId, {
    emailCiphertext: "G".repeat(52),
    cryptoVersion: 3,
  });
  await updatePassword(halfEmail.req, halfEmail.res);
  assert.equal(halfEmail.getStatus(), 400);

  const crossUserUpdate = createContext(otherUserId, entryId, {
    ciphertext: "E".repeat(64),
    iv: "F".repeat(16),
    cryptoVersion: 3,
  });
  await updatePassword(crossUserUpdate.req, crossUserUpdate.res);
  assert.equal(crossUserUpdate.getStatus(), 404);
  assert.equal(lastFilter.userId, otherUserId);

  console.log("✔ Vault updates accept only ciphertext and remain owner-scoped.");
}

runTests().catch((error) => {
  console.error("Ciphertext vault update test failed:", error);
  process.exitCode = 1;
});
