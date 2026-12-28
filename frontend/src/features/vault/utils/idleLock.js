export const IDLE_LIMIT_MS = 15 * 60 * 1000

// The last activity time is kept in localStorage so that all tabs share it and
// it survives a closed tab. The Map is a fallback when storage is blocked.
const memory = new Map()
export const activityKey = (userId) => `keynest:last-activity:${userId}`

export const markActivity = (userId, now = Date.now()) => {
  memory.set(userId, now)
  try {
    globalThis.localStorage?.setItem(activityKey(userId), String(now))
  } catch {
    // The in-memory copy still covers this tab.
  }
}

export const clearActivity = (userId) => {
  memory.delete(userId)
  try {
    globalThis.localStorage?.removeItem(activityKey(userId))
  } catch {
    // Nothing else to remove.
  }
}

// A missing timestamp counts as expired: locking is the safe default, and it is
// how a lock or logout in one tab reaches the others.
export const isIdleExpired = (userId, now = Date.now()) => {
  let last
  try {
    last = globalThis.localStorage
      ? Number(globalThis.localStorage.getItem(activityKey(userId)))
      : memory.get(userId)
  } catch {
    last = memory.get(userId)
  }
  return !last || now - last >= IDLE_LIMIT_MS
}
