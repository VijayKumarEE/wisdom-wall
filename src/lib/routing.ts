export type Route =
  | { name: 'wall' }
  | { name: 'spotlight'; person: string | null }
  | { name: 'draw'; room: string | null }
  | { name: 'hotseat'; room: string | null }
  | { name: 'kudos'; person: string | null }

export function parseRoute(hash: string): Route {
  const path = hash.startsWith('#') ? hash.slice(1) : hash
  const pathname = path.split('?')[0]
  const segments = pathname.split('/').filter((segment) => segment.length > 0)

  if (segments[0] === 'spotlight') {
    return {
      name: 'spotlight',
      person: segments[1] ? decodeURIComponent(segments[1]) : null,
    }
  }

  if (segments[0] === 'draw') {
    return {
      name: 'draw',
      room: segments[1] ? decodeURIComponent(segments[1]).toUpperCase() : null,
    }
  }

  if (segments[0] === 'hotseat') {
    return {
      name: 'hotseat',
      room: segments[1] ? decodeURIComponent(segments[1]).toUpperCase() : null,
    }
  }

  if (segments[0] === 'kudos') {
    return {
      name: 'kudos',
      person: segments[1] ? decodeURIComponent(segments[1]) : null,
    }
  }

  return { name: 'wall' }
}

export function spotlightHash(person: string): string {
  return `#/spotlight/${encodeURIComponent(person)}`
}

export function goToSpotlight(person: string): void {
  window.location.hash = spotlightHash(person)
}

export function hotseatHash(room: string): string {
  return `#/hotseat/${encodeURIComponent(room)}`
}

export function goToHotseat(room: string): void {
  window.location.hash = hotseatHash(room)
}

export function kudosHash(person: string): string {
  return `#/kudos/${encodeURIComponent(person)}`
}

export function goToKudos(person: string): void {
  window.location.hash = kudosHash(person)
}