const express = require("express");

const {
  createPassword,
  getPasswords,
  deletePassword,
  updatePassword,
  createVaultKey,
  getVaultKey,
  updateVaultKey,
} = require("../controllers/store.controllers");

const protect = require(
  "../middlewares/auth.middleware"
);
const requireUser = require("../middlewares/user.middleware");
const { createRateLimit } = require("../middlewares/rateLimit.middleware");
const csrfProtection = require("../middlewares/csrf.middleware");

const router = express.Router();
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

const createRateLimitByUser = createRateLimit({
  name: "vault-create",
  limit: 10,
  window: "1 m",
  identifier: (req) => req.user.id,
});
const updateRateLimitByUser = createRateLimit({
  name: "vault-update",
  limit: 20,
  window: "1 m",
  identifier: (req) => req.user.id,
});
const vaultKeyWriteRateLimit = createRateLimit({
  name: "vault-key-write",
  limit: 5,
  window: "1 m",
  identifier: (req) => req.user.id,
});
const vaultReadRateLimit = createRateLimit({
  name: "vault-read",
  limit: 120,
  window: "1 m",
  identifier: (req) => req.user.id,
});
const vaultDeleteRateLimit = createRateLimit({
  name: "vault-delete",
  limit: 20,
  window: "1 m",
  identifier: (req) => req.user.id,
});


// GET /api/store
router.get(
  "/",
  protect,
  requireUser,
  csrfProtection,
  vaultReadRateLimit,
  getPasswords
);

router.get(
  "/key",
  protect,
  requireUser,
  csrfProtection,
  vaultReadRateLimit,
  getVaultKey
);

router.post(
  "/key",
  protect,
  requireUser,
  csrfProtection,
  vaultKeyWriteRateLimit,
  createVaultKey
);

router.put(
  "/key",
  protect,
  requireUser,
  csrfProtection,
  vaultKeyWriteRateLimit,
  updateVaultKey
);

// POST /api/store/create
router.post(
  "/create",
  protect,
  requireUser,
  csrfProtection,
  createRateLimitByUser,
  createPassword
);


// PATCH /api/store/:id
router.patch(
  "/:id",
  protect,
  requireUser,
  csrfProtection,
  updateRateLimitByUser,
  updatePassword
);

// DELETE /api/store/:id
router.delete("/:id", 
  protect,
  requireUser,
  csrfProtection,
  vaultDeleteRateLimit,
  deletePassword
);


module.exports = router;