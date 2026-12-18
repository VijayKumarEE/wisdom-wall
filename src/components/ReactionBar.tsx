import { useState } from 'react'
import type { ReactionCounts, ReactionKind } from '../lib/types.ts'
import { addReaction } from '../lib/api.ts'

const KINDS: ReactionKind[] = ['been_there', 'ha', 'wise']

const LABELS: Record<ReactionKind, string> = {
  been_there: 'Been there',
  ha: 'Ha!',
  wise: 'Wise',
}

const EMOJIS: Record<ReactionKind, string> = {
  been_there: '🙋',
  ha: '😂',
  wise: '🧠',
}

function reactionKey(postId: string, kind: ReactionKind): string {
  return `wisdom-wall-reacted-${postId}-${kind}`
}

interface ReactionBarProps {
  postId: string
  counts: ReactionCounts
  onSuccess?: () => void
}

function ReactionBar({ postId, counts, onSuccess }: ReactionBarProps) {
  const [reacted, setReacted] = useState<Set<ReactionKind>>(() => {
    const set = new Set<ReactionKind>()
    for (const kind of KINDS) {
      try {
        if (localStorage.getItem(reactionKey(postId, kind))) {
          set.add(kind)
        }
      } catch {
        // localStorage unavailable; treat as not reacted
      }
    }
    return set
  })
  const [pending, setPending] = useState<Set<ReactionKind>>(new Set())
  const [error, setError] = useState<string | null>(null)

  const persist = (kind: ReactionKind): void => {
    try {
      localStorage.setItem(reactionKey(postId, kind), '1')
    } catch {
      // localStorage unavailable
    }
  }

  const handleClick = async (kind: ReactionKind): Promise<void> => {
    if (reacted.has(kind)) {
      return
    }
    setReacted((prev) => new Set([...prev, kind]))
    setPending((prev) => new Set([...prev, kind]))
    setError(null)
    try {
      const result = await addReaction(postId, kind)
      setPending((prev) => {
        const next = new Set(prev)
        next.delete(kind)
        return next
      })
      if (result.ok === false && result.reason === 'already') {
        persist(kind)
        onSuccess?.()
        return
      }
      persist(kind)
      onSuccess?.()
    } catch (err) {
      setReacted((prev) => {
        const next = new Set(prev)
        next.delete(kind)
        return next
      })
      setPending((prev) => {
        const next = new Set(prev)
        next.delete(kind)
        return next
      })
      setError(err instanceof Error ? err.message : 'Could not add reaction. Try again.')
    }
  }

  const displayCount = (kind: ReactionKind): number => {
    return (counts[kind] ?? 0) + (pending.has(kind) ? 1 : 0)
  }

  return (
    <div className="reaction-bar">
      {KINDS.map((kind) => {
        const done = reacted.has(kind)
        const count = displayCount(kind)
        return (
          <button
            key={kind}
            type="button"
            className={`reaction-btn ${done ? 'reacted' : ''}`}
            disabled={done}
            aria-pressed={done}
            aria-label={`${LABELS[kind]}: ${count} reactions`}
            onClick={() => handleClick(kind)}
          >
            <span className="reaction-emoji" aria-hidden="true">
              {EMOJIS[kind]}
            </span>
            <span className="reaction-label">{LABELS[kind]}</span>
            <span className="reaction-count">{count}</span>
          </button>
        )
      })}
      {error && <div className="banner error small">{error}</div>}
    </div>
  )
}

export default ReactionBar
