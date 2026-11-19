const mongoose = require("mongoose");

const passwordSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    website: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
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
    cryptoVersion: {
      type: Number,
      required: true,
      enum: [2],
      default: 2,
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
