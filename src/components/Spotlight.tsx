import { useCallback, useEffect, useState, type ChangeEvent } from 'react'
import type { Post, PostWithMeta, Reaction, ReactionCounts } from '../lib/types.ts'
import { fetchPosts } from '../lib/api.ts'
import { getClientId } from '../lib/identity.ts'
import { spotlightPromptKeys } from '../lib/spotlight.ts'
import { goToSpotlight } from '../lib/routing.ts'
import { subscribeToLive } from '../lib/live.ts'
import { TEAM } from '../team.ts'
import PostCard from './PostCard.tsx'
import SpotlightNoteForm from './SpotlightNoteForm.tsx'

const EMPTY_COUNTS: ReactionCounts = { been_there: 0, ha: 0, wise: 0 }

interface SpotlightProps {
  profile: string | null
  person: string
  presenter: boolean
  onPresenterChange: (presenter: boolean) => void
}

interface SpotlightColumnProps {
  title: string
  promptKey: string
  promptLabel: string
  posts: PostWithMeta[]
  profile: string | null
  presenter: boolean
  loading: boolean
  error: string | null
  onCreated: (post: Post) => void
}

function insertNewest(posts: PostWithMeta[], post: PostWithMeta): PostWithMeta[] {
  if (posts.some((entry) => entry.id === post.id)) {
    return posts
  }
  return [post, ...posts]
}

function bumpReaction(posts: PostWithMeta[], reaction: Reaction): PostWithMeta[] {
  return posts.map((post) =>
    post.id === reaction.post_id
      ? {
          ...post,
          reactions: {
            ...post.reactions,
            [reaction.kind]: (post.reactions[reaction.kind] ?? 0) + 1,
          },
        }
      : post,
  )
}

function SpotlightColumn({
  title,
  promptKey,
  promptLabel,
  posts,
  profile,
  presenter,
  loading,
  error,
  onCreated,
}: SpotlightColumnProps) {
  return (
    <section className="spotlight-column">
      <h3>{title}</h3>
      {!presenter && (
        <SpotlightNoteForm promptKey={promptKey} profile={profile} onCreated={onCreated} />
      )}
      {loading && <p className="spotlight-loading">Loading notes…</p>}
      {error && <div className="banner error">{error}</div>}
      {!loading && !error && posts.length === 0 && (
        <p className="spotlight-empty">No notes yet. Be the first to share one.</p>
      )}
      {!loading && !error && posts.length > 0 && (
        <ul className="spotlight-list">
          {posts.map((post) => (
            <li key={post.id}>
              <PostCard post={post} promptLabel={promptLabel} profile={profile ?? ''} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Spotlight({ profile, person, presenter, onPresenterChange }: SpotlightProps) {
  const clientId = getClientId()
  const [learnPosts, setLearnPosts] = useState<PostWithMeta[]>([])
  const [unlearnPosts, setUnlearnPosts] = useState<PostWithMeta[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const keys = spotlightPromptKeys(person)

    ;(async () => {
      try {
        const [learn, unlearn] = await Promise.all([
          fetchPosts({ promptKey: keys.learn }),
          fetchPosts({ promptKey: keys.unlearn }),
        ])
        if (cancelled) {
          return
        }
        setLearnPosts(learn)
        setUnlearnPosts(unlearn)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load spotlight notes')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [person])

  useEffect(() => {
    const keys = spotlightPromptKeys(person)

    return subscribeToLive({
      onPost: (post) => {
        if (post.parent_id) {
          return
        }
        if (post.prompt_key !== keys.learn && post.prompt_key !== keys.unlearn) {
          return
        }
        const entry: PostWithMeta = { ...post, reactions: EMPTY_COUNTS, replies: [] }
        if (post.prompt_key === keys.learn) {
          setLearnPosts((prev) => insertNewest(prev, entry))
        } else {
          setUnlearnPosts((prev) => insertNewest(prev, entry))
        }
      },
      onReaction: (reaction) => {
        if (reaction.client_id === clientId) {
          return
        }
        setLearnPosts((prev) => bumpReaction(prev, reaction))
        setUnlearnPosts((prev) => bumpReaction(prev, reaction))
      },
    })
  }, [person, clientId])

  const handleCreated = useCallback(
    (post: Post) => {
      const keys = spotlightPromptKeys(person)
      const entry: PostWithMeta = { ...post, reactions: EMPTY_COUNTS, replies: [] }
      if (post.prompt_key === keys.learn) {
        setLearnPosts((prev) => insertNewest(prev, entry))
      } else if (post.prompt_key === keys.unlearn) {
        setUnlearnPosts((prev) => insertNewest(prev, entry))
      }
    },
    [person],
  )

  useEffect(() => {
    if (!presenter) {
      return
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onPresenterChange(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [presenter, onPresenterChange])

  const learnTitle = `One thing I'd LEARN from ${person}`
  const unlearnTitle = `One thing I'd UNLEARN or do differently from ${person}'s approach (kindly)`

  return (
    <section className={`spotlight ${presenter ? 'spotlight-presenter' : ''}`}>
      {!presenter && (
        <div className="spotlight-toolbar">
          <label className="spotlight-picker-label" htmlFor="spotlight-person">
            Who is this about?
          </label>
          <select
            id="spotlight-person"
            className="person-select"
            value={person}
            onChange={(event: ChangeEvent<HTMLSelectElement>) => goToSpotlight(event.target.value)}
          >
            {TEAM.map((member) => (
              <option key={member} value={member}>
                {member}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="presenter-toggle"
            onClick={() => onPresenterChange(true)}
            aria-pressed={false}
          >
            Presenter mode
          </button>
        </div>
      )}

      {presenter ? (
        <>
          <div className="presenter-header">
            <h2>{person}</h2>
            <button
              type="button"
              className="presenter-exit"
              onClick={() => onPresenterChange(false)}
            >
              Exit
            </button>
          </div>
          <p className="presenter-counts">
            LEARN: {learnPosts.length} notes · UNLEARN: {unlearnPosts.length} notes
          </p>
          <div className="spotlight-columns spotlight-columns--presenter">
            <SpotlightColumn
              title={learnTitle}
              promptKey={spotlightPromptKeys(person).learn}
              promptLabel="Learn"
              posts={learnPosts}
              profile={profile}
              presenter
              loading={loading}
              error={error}
              onCreated={handleCreated}
            />
            <SpotlightColumn
              title={unlearnTitle}
              promptKey={spotlightPromptKeys(person).unlearn}
              promptLabel="Unlearn"
              posts={unlearnPosts}
              profile={profile}
              presenter
              loading={loading}
              error={error}
              onCreated={handleCreated}
            />
          </div>
        </>
      ) : (
        <>
          <p className="spotlight-reminder">
            Be kind and specific. This is about growth, not criticism.
          </p>
          <div className="spotlight-columns">
            <SpotlightColumn
              title={learnTitle}
              promptKey={spotlightPromptKeys(person).learn}
              promptLabel="Learn"
              posts={learnPosts}
              profile={profile}
              presenter={false}
              loading={loading}
              error={error}
              onCreated={handleCreated}
            />
            <SpotlightColumn
              title={unlearnTitle}
              promptKey={spotlightPromptKeys(person).unlearn}
              promptLabel="Unlearn"
              posts={unlearnPosts}
              profile={profile}
              presenter={false}
              loading={loading}
              error={error}
              onCreated={handleCreated}
            />
          </div>
        </>
      )}
    </section>
  )
}

export default Spotlight