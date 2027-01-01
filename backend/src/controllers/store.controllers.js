const mongoose = require("mongoose");
const Password = require("../models/store.model");
const VaultKey = require("../models/vaultKey.model");
const {
  MAX_VAULT_ENTRIES,
  ensureVaultEntryCount,
  reserveVaultEntrySlot,
  releaseVaultEntrySlot,
} = require("../utils/vaultEntryLimit");
const logDataSource = require("../utils/dataSourceLogger");
const {
  getVaultEntriesCacheKey,
  invalidateVaultEntriesCache,
  readVaultEntriesCache,
  writeVaultEntriesCache,
} = require("../utils/vaultEntriesCache");

const MAX_CIPHERTEXT_LENGTH = 20000;
const MAX_EMAIL_CIPHERTEXT_LENGTH = 2000;
const MAX_NAME_CIPHERTEXT_LENGTH = 1500;
const ENTRY_VERSION = 3;
const KDF = "PBKDF2-SHA-256";
const KDF_ITERATIONS = 600000;
const KEY_FIELDS = [
  "formatVersion",
  "kdf",
  "kdfIterations",
  "salt",
  "passphraseWrapper",
  "recoveryWrapper",
  "keyCheck",
];
const UPDATE_FIELDS = [
  "websiteCiphertext",
  "websiteIv",
  "ciphertext",
  "iv",
  "emailCiphertext",
  "emailIv",
  "cryptoVersion",
];
const ENTRY_FIELDS = ["id", ...UPDATE_FIELDS];

const hasOnlyFields = (value, fields) =>
  value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).every((field) => fields.includes(field));

const isBase64Url = (value, length) =>
  typeof value === "string" &&
  value.length === length &&
  /^[A-Za-z0-9_-]+$/.test(value);

const validCiphertext = (value) =>
  typeof value === "string" &&
  value.length >= 24 &&
  value.length <= MAX_CIPHERTEXT_LENGTH &&
  value.length % 4 !== 1 &&
  /^[A-Za-z0-9_-]+$/.test(value);

const validateWrappedKey = (wrapper) =>
  hasOnlyFields(wrapper, ["ciphertext", "iv"]) &&
  isBase64Url(wrapper.ciphertext, 64) &&
  isBase64Url(wrapper.iv, 16);

const validateKeyCheck = (keyCheck) =>
  hasOnlyFields(keyCheck, ["ciphertext", "iv"]) &&
  validCiphertext(keyCheck.ciphertext) &&
  keyCheck.ciphertext.length <= 128 &&
  isBase64Url(keyCheck.iv, 16);

const validateKeyBody = (body) =>
  hasOnlyFields(body, KEY_FIELDS) &&
  body.formatVersion === 2 &&
  body.kdf === KDF &&
  body.kdfIterations === KDF_ITERATIONS &&
  isBase64Url(body.salt, 22) &&
  validateWrappedKey(body.passphraseWrapper) &&
  validateWrappedKey(body.recoveryWrapper) &&
  validateKeyCheck(body.keyCheck);

// Email ciphertext and IV travel together: both encrypted, or both null.
const validEmailEnvelope = ({ emailCiphertext, emailIv }) =>
  (emailCiphertext === null && emailIv === null) ||
  (validCiphertext(emailCiphertext) &&
    emailCiphertext.length <= MAX_EMAIL_CIPHERTEXT_LENGTH &&
    isBase64Url(emailIv, 16));

// The entry name arrives encrypted; the server never sees it.
const validNameEnvelope = ({ websiteCiphertext, websiteIv }) =>
  validCiphertext(websiteCiphertext) &&
  websiteCiphertext.length <= MAX_NAME_CIPHERTEXT_LENGTH &&
  isBase64Url(websiteIv, 16);

const validateEntryPayload = (body) =>
  hasOnlyFields(body, ENTRY_FIELDS) &&
  typeof body.id === "string" &&
  /^[a-f\d]{24}$/i.test(body.id) &&
  validNameEnvelope(body) &&
  validCiphertext(body.ciphertext) &&
  isBase64Url(body.iv, 16) &&
  validEmailEnvelope(body) &&
  body.cryptoVersion === ENTRY_VERSION;

// Password and email can each be changed on their own, so an email edit never
// needs the password to be decrypted in the browser.
const validatePartialEntryPayload = (body) => {
  if (!hasOnlyFields(body, UPDATE_FIELDS)) return false;

  const hasPassword = body.ciphertext !== undefined || body.iv !== undefined;
  const hasEmail = body.emailCiphertext !== undefined || body.emailIv !== undefined;

  const hasName = body.websiteCiphertext !== undefined || body.websiteIv !== undefined;

  if (!hasPassword && !hasEmail && !hasName) return false;

  return (
    body.cryptoVersion === ENTRY_VERSION &&
    (!hasPassword || (validCiphertext(body.ciphertext) && isBase64Url(body.iv, 16))) &&
    (!hasEmail || validEmailEnvelope(body)) &&
    (!hasName || validNameEnvelope(body))
  );
};

const keyResponse = (record) => ({
  formatVersion: record.formatVersion,
  kdf: record.kdf,
  kdfIterations: record.kdfIterations,
  salt: record.salt,
  passphraseWrapper: record.passphraseWrapper,
  recoveryWrapper: record.recoveryWrapper,
  keyCheck: record.keyCheck,
  keyVersion: record.keyVersion,
});

const entryResponse = (entry) => ({
  id: entry._id,
  // Plain name, only present on entries saved before names were encrypted.
  website: entry.website ?? null,
  websiteCiphertext: entry.websiteCiphertext ?? null,
  websiteIv: entry.websiteIv ?? null,
  ciphertext: entry.ciphertext,
  iv: entry.iv,
  emailCiphertext: entry.emailCiphertext ?? null,
  emailIv: entry.emailIv ?? null,
  cryptoVersion: entry.cryptoVersion,
  createdAt: entry.createdAt,
  updatedAt: entry.updatedAt,
});

const getVaultKey = async (req, res) => {
  try {
    const record = await VaultKey.findOne({ userId: req.user.id }).lean();
    logDataSource("GET /api/store/key", "mongodb");
    return res.status(200).json({
      success: true,
      data: record ? keyResponse(record) : null,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to load vault key metadata.",
    });
  }
};

const createVaultKey = async (req, res) => {
  if (!validateKeyBody(req.body)) {
    return res.status(400).json({
      success: false,
      message: "Invalid vault key metadata.",
    });
  }

  try {
    const record = await VaultKey.create({
      userId: req.user.id,
      formatVersion: 2,
      ...req.body,
      keyVersion: 1,
    });
    return res.status(201).json({
      success: true,
      data: keyResponse(record),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Vault key metadata already exists.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to create vault key metadata.",
    });
  }
};

const updateVaultKey = async (req, res) => {
  const { keyVersion, ...body } = req.body || {};
  if (
    !Number.isSafeInteger(keyVersion) ||
    keyVersion < 1 ||
    !validateKeyBody(body)
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid vault key metadata.",
    });
  }

  try {
    const record = await VaultKey.findOneAndUpdate(
      { userId: req.user.id, keyVersion },
      {
        $set: {
          formatVersion: 2,
          ...body,
        },
        $inc: { keyVersion: 1 },
      },
      { returnDocument: "after", runValidators: true }
    ).lean();

    if (!record) {
      return res.status(409).json({
        success: false,
        message: "Vault key metadata changed; reload and try again.",
      });
    }

    return res.status(200).json({
      success: true,
      data: keyResponse(record),
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to update vault key metadata.",
    });
  }
};

const getPasswords = async (req, res) => {
  try {
    const cacheKey = await getVaultEntriesCacheKey(req.user.id);
    const cachedResponse = await readVaultEntriesCache(cacheKey);
    if (cachedResponse) {
      logDataSource("GET /api/store", "redis-cache");
      return res.status(200).json(cachedResponse);
    }

    const entries = await Password.find({ userId: req.user.id })
      .select("_id website websiteCiphertext websiteIv ciphertext iv emailCiphertext emailIv cryptoVersion createdAt updatedAt")
      .sort({ createdAt: -1, _id: -1 })
      .lean();

    const response = {
      success: true,
      count: entries.length,
      limit: MAX_VAULT_ENTRIES,
      data: entries.map(entryResponse),
    };
    logDataSource("GET /api/store", "mongodb");
    await writeVaultEntriesCache(cacheKey, response);
    return res.status(200).json(response);
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to load vault entries.",
    });
  }
};

const createPassword = async (req, res) => {
  const body = req.body || {};
  if (!validateEntryPayload(body)) {
    return res.status(400).json({
      success: false,
      message: "Invalid encrypted vault entry.",
    });
  }

  const userId = req.user.id;
  const session = await mongoose.startSession();

  try {
    let created;
    await session.withTransaction(async () => {
      await reserveVaultEntrySlot(userId, session);
      [created] = await Password.create(
        [{
          _id: body.id,
          userId,
          websiteCiphertext: body.websiteCiphertext,
          websiteIv: body.websiteIv,
          ciphertext: body.ciphertext,
          iv: body.iv,
          emailCiphertext: body.emailCiphertext,
          emailIv: body.emailIv,
          cryptoVersion: body.cryptoVersion,
        }],
        { session }
      );
    });
    await invalidateVaultEntriesCache(userId);

    return res.status(201).json({
      success: true,
      message: "Encrypted vault entry created.",
      data: entryResponse(created),
    });
  } catch (error) {
    if (error.code === "VAULT_LIMIT_REACHED") {
      return res.status(409).json({
        success: false,
        code: "VAULT_LIMIT_REACHED",
        message: "Vault entry limit reached.",
      });
    }
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Vault entry ID already exists.",
      });
    }
    return res.status(500).json({
      success: false,
      message: "Unable to create encrypted vault entry.",
    });
  } finally {
    await session.endSession();
  }
};

const updatePassword = async (req, res) => {
  const body = req.body || {};
  if (!validatePartialEntryPayload(body)) {
    return res.status(400).json({
      success: false,
      message: "Invalid encrypted vault entry update.",
    });
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid vault entry ID.",
    });
  }

  const updates = {};
  for (const field of UPDATE_FIELDS) {
    if (body[field] !== undefined) updates[field] = body[field];
  }

  try {
    const entry = await Password.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      // A newly encrypted name also removes any old plain one.
      {
        $set: updates,
        ...(updates.websiteCiphertext ? { $unset: { website: 1 } } : {}),
      },
      { returnDocument: "after", runValidators: true }
    ).lean();

    if (!entry) {
      return res.status(404).json({
        success: false,
        message: "Vault entry not found.",
      });
    }

    await invalidateVaultEntriesCache(req.user.id);
    return res.status(200).json({
      success: true,
      message: "Encrypted vault entry updated.",
      data: entryResponse(entry),
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to update encrypted vault entry.",
    });
  }
};

const deletePassword = async (req, res) => {
  const userId = req.user.id;
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid vault entry ID.",
    });
  }

  const session = await mongoose.startSession();
  try {
    let deleted;
    await session.withTransaction(async () => {
      await ensureVaultEntryCount(userId, session);
      deleted = await Password.findOneAndDelete({
        _id: id,
        userId,
      }).session(session);
      if (deleted) {
        await releaseVaultEntrySlot(userId, session);
      }
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Vault entry not found.",
      });
    }

    await invalidateVaultEntriesCache(userId);
    return res.status(200).json({
      success: true,
      message: "Vault entry deleted.",
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to delete vault entry.",
    });
  } finally {
    await session.endSession();
  }
};

module.exports = {
  createPassword,
  createVaultKey,
  deletePassword,
  getPasswords,
  getVaultKey,
  updatePassword,
  updateVaultKey,
};
