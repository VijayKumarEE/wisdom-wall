const CLIENT_ID_KEY = 'wisdom-wall-client-id'
const PROFILE_KEY = 'wisdom-wall-display-name'

let clientIdCache: string | null = null

export function getClientId(): string {
  if (clientIdCache) {
    return clientIdCache
  }
  try {
    const stored = localStorage.getItem(CLIENT_ID_KEY)
    if (stored) {
      clientIdCache = stored
      return stored
    }
    const id = crypto.randomUUID()
    try {
      localStorage.setItem(CLIENT_ID_KEY, id)
    } catch {
      // localStorage unavailable; fall back to in-memory only
    }
    clientIdCache = id
    return id
  } catch {
    const id = crypto.randomUUID()
    clientIdCache = id
    return id
  }
}

export function getProfile(): string | null {
  try {
    return localStorage.getItem(PROFILE_KEY)
  } catch {
    return null
  }
}

export function setProfile(name: string): void {
  try {
    const trimmed = name.trim()
    if (trimmed) {
      localStorage.setItem(PROFILE_KEY, trimmed)
    } else {
      localStorage.removeItem(PROFILE_KEY)
    }
  } catch {
    // localStorage unavailable; profile not persisted
  }
}
