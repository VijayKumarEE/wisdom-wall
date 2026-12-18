export const SPOTLIGHT_PREFIX = 'spotlight:'

export function isSpotlightPost(post: { prompt_key: string }): boolean {
  return post.prompt_key.startsWith(SPOTLIGHT_PREFIX)
}

export function spotlightPromptKeys(person: string): { learn: string; unlearn: string } {
  return {
    learn: `${SPOTLIGHT_PREFIX}${person}:learn`,
    unlearn: `${SPOTLIGHT_PREFIX}${person}:unlearn`,
  }
}