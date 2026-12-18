export const NON_WALL_PREFIXES = ['spotlight:', 'kudos:']

export function isWallKey(promptKey: string): boolean {
  return !NON_WALL_PREFIXES.some((prefix) => promptKey.startsWith(prefix))
}
