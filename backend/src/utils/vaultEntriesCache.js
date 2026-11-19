const crypto = require("node:crypto");
const { getRedisClient } = require("../middlewares/rateLimit.middleware");

const CACHE_TTL_SECONDS = 30;
const CACHE_PREFIX = "password-manager:vault-entries:v1";
const VERSION_PREFIX = `${CACHE_PREFIX}:version`;

const isConfigured = () =>
  Boolean(
    process.env.UPSTASH_REDIS_REST_URL &&
      process.env.UPSTASH_REDIS_REST_TOKEN
  );

const getUserCachePrefix = (userId) =>
  crypto.createHash("sha256").update(userId).digest("hex");

const getVaultEntriesCacheKey = async (userId) => {
  if (!isConfigured() || typeof userId !== "string" || !userId) return null;

  try {
    const userCachePrefix = getUserCachePrefix(userId);
    const version =
      (await getRedisClient().get(`${VERSION_PREFIX}:${userCachePrefix}`)) ?? 0;
    return `${CACHE_PREFIX}:${userCachePrefix}:${version}`;
  } catch (error) {
    console.warn(
      "[vault-entries-cache] Upstash read failed; using MongoDB.",
      error.name || "Error"
    );
    return null;
  }
};

const readVaultEntriesCache = async (key) => {
  if (!key) return null;

  try {
    return await getRedisClient().get(key);
  } catch (error) {
    console.warn(
      "[vault-entries-cache] Upstash read failed; using MongoDB.",
      error.name || "Error"
    );
    return null;
  }
};

const writeVaultEntriesCache = async (key, value) => {
  if (!key) return;

  try {
    await getRedisClient().set(key, value, { ex: CACHE_TTL_SECONDS });
  } catch (error) {
    console.warn(
      "[vault-entries-cache] Upstash write failed.",
      error.name || "Error"
    );
  }
};

const invalidateVaultEntriesCache = async (userId) => {
  if (!isConfigured() || typeof userId !== "string" || !userId) return;

  try {
    const userCachePrefix = getUserCachePrefix(userId);
    await getRedisClient().incr(`${VERSION_PREFIX}:${userCachePrefix}`);
  } catch (error) {
    console.warn(
      "[vault-entries-cache] Upstash invalidation failed; cached entries expire by TTL.",
      error.name || "Error"
    );
  }
};

module.exports = {
  CACHE_TTL_SECONDS,
  getVaultEntriesCacheKey,
  invalidateVaultEntriesCache,
  readVaultEntriesCache,
  writeVaultEntriesCache,
};
