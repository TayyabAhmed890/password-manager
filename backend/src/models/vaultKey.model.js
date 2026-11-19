const mongoose = require("mongoose");

const wrappedKeySchema = new mongoose.Schema(
  {
    ciphertext: {
      type: String,
      required: true,
      match: /^[A-Za-z0-9_-]{64}$/,
    },
    iv: {
      type: String,
      required: true,
      match: /^[A-Za-z0-9_-]{16}$/,
    },
  },
  {
    _id: false,
    strict: "throw",
  }
);

const keyCheckSchema = new mongoose.Schema(
  {
    ciphertext: {
      type: String,
      required: true,
      minlength: 22,
      maxlength: 128,
      match: /^[A-Za-z0-9_-]+$/,
    },
    iv: {
      type: String,
      required: true,
      match: /^[A-Za-z0-9_-]{16}$/,
    },
  },
  {
    _id: false,
    strict: "throw",
  }
);

const vaultKeySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
      unique: true,
    },
    formatVersion: {
      type: Number,
      required: true,
      enum: [2],
      default: 2,
    },
    kdf: {
      type: String,
      required: true,
      enum: ["PBKDF2-SHA-256"],
    },
    kdfIterations: {
      type: Number,
      required: true,
      enum: [600000],
    },
    salt: {
      type: String,
      required: true,
      match: /^[A-Za-z0-9_-]{22}$/,
    },
    passphraseWrapper: {
      type: wrappedKeySchema,
      required: true,
    },
    recoveryWrapper: {
      type: wrappedKeySchema,
      required: true,
    },
    keyCheck: {
      type: keyCheckSchema,
      required: true,
    },
    keyVersion: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },
  },
  {
    timestamps: true,
    strict: "throw",
  }
);

module.exports = mongoose.model("vaultKey", vaultKeySchema);
