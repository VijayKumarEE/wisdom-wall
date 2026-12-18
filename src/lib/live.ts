import { useSyncExternalStore } from 'react'
import type { Post, Reaction } from './types.ts'
import { subscribeToChanges } from './api.ts'

interface LiveHandlers {
  onPost: (post: Post) => void
  onReaction: (reaction: Reaction) => void
}

const handlers = new Set<LiveHandlers>()
const listeners = new Set<() => void>()
let channelUnsubscribe: (() => void) | null = null
let live = false

function setLive(value: boolean): void {
  if (live === value) {
    return
  }
  live = value
  for (const listener of listeners) {
    listener()
  }
}

export function subscribeToLive(next: LiveHandlers): () => void {
  handlers.add(next)

  if (channelUnsubscribe === null) {
    setLive(true)
    channelUnsubscribe = subscribeToChanges(
      (post) => {
        for (const handler of handlers) {
          handler.onPost(post)
        }
      },
      (reaction) => {
        for (const handler of handlers) {
          handler.onReaction(reaction)
        }
      },
    )
  }

  return () => {
    handlers.delete(next)
    if (handlers.size === 0 && channelUnsubscribe) {
      channelUnsubscribe()
      channelUnsubscribe = null
      setLive(false)
    }
  }
}

export function subscribeLiveStatus(onChange: () => void): () => void {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

export function getLiveStatus(): boolean {
  return live
}

export function useLiveStatus(): boolean {
  return useSyncExternalStore(subscribeLiveStatus, getLiveStatus)
}