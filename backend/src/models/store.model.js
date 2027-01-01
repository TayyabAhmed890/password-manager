const mongoose = require("mongoose");

const passwordSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    // Legacy plain name. New entries only store the encrypted one below.
    website: {
      type: String,
      trim: true,
      maxlength: 255,
    },
    websiteCiphertext: {
      type: String,
      maxlength: 1500,
    },
    websiteIv: {
      type: String,
      match: /^[A-Za-z0-9_-]{16}$/,
    },
    ciphertext: {
      type: String,
      required: true,
      maxlength: 20000,
    },
    iv: {
      type: String,
      required: true,
      match: /^[A-Za-z0-9_-]{16}$/,
    },
    // Email is encrypted apart from the password so the list can show it
    // without decrypting the password. Both fields are null when there is none.
    emailCiphertext: {
      type: String,
      default: null,
      maxlength: 2000,
    },
    emailIv: {
      type: String,
      default: null,
      match: /^[A-Za-z0-9_-]{16}$/,
    },
    cryptoVersion: {
      type: Number,
      required: true,
      enum: [3],
      default: 3,
    },
  },
  {
    timestamps: true,
    strict: "throw",
  }
);

passwordSchema.index({
  userId: 1,
  createdAt: -1,
});

module.exports = mongoose.model("password", passwordSchema);
