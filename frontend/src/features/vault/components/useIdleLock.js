import { useEffect } from 'react'
import { activityKey, isIdleExpired, markActivity } from '../utils/idleLock'

const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart']
const CHECK_EVERY_MS = 15_000
const WRITE_EVERY_MS = 5_000

export const useIdleLock = ({ userId, enabled, onIdle }) => {
  useEffect(() => {
    if (!enabled) return undefined
    let lastWrite = 0
    let fired = false

    const lockIfIdle = () => {
      if (fired || !isIdleExpired(userId)) return fired
      fired = true
      onIdle()
      return true
    }

    const handleActivity = () => {
      // Check first: the first mouse move after a long break must not revive the session.
      if (lockIfIdle() || Date.now() - lastWrite < WRITE_EVERY_MS) return
      lastWrite = Date.now()
      markActivity(userId)
    }

    const handleStorage = (event) => {
      if (event.key === activityKey(userId) && event.newValue === null) lockIfIdle()
    }

    const options = { capture: true, passive: true }
    ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, handleActivity, options))
    window.addEventListener('storage', handleStorage)
    // Background tabs throttle timers, so also check as soon as the tab returns.
    document.addEventListener('visibilitychange', lockIfIdle)
    const interval = window.setInterval(lockIfIdle, CHECK_EVERY_MS)

    return () => {
      ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, handleActivity, options))
      window.removeEventListener('storage', handleStorage)
      document.removeEventListener('visibilitychange', lockIfIdle)
      window.clearInterval(interval)
    }
  }, [enabled, onIdle, userId])
}
