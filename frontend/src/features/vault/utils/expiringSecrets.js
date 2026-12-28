// Holds revealed secrets and forgets each one after `ttlMs`.
export const createExpiringSecrets = ({ ttlMs, onChange }) => {
  let secrets = {}
  const timers = new Map()

  const hide = (id) => {
    clearTimeout(timers.get(id))
    timers.delete(id)
    if (!(id in secrets)) return
    const next = { ...secrets }
    delete next[id]
    secrets = next
    onChange(secrets)
  }

  const reveal = (id, value) => {
    // Revealing again restarts the countdown.
    clearTimeout(timers.get(id))
    timers.set(id, setTimeout(() => hide(id), ttlMs))
    secrets = { ...secrets, [id]: value }
    onChange(secrets)
  }

  const clear = () => {
    timers.forEach(clearTimeout)
    timers.clear()
    secrets = {}
    onChange(secrets)
  }

  return { reveal, hide, clear }
}
