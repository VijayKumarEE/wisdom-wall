export type Route =
  | { name: 'wall' }
  | { name: 'spotlight'; person: string | null }
  | { name: 'draw'; room: string | null }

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

  return { name: 'wall' }
}

export function spotlightHash(person: string): string {
  return `#/spotlight/${encodeURIComponent(person)}`
}

export function goToSpotlight(person: string): void {
  window.location.hash = spotlightHash(person)
}