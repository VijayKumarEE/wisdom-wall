import { useCallback, useEffect, useRef, useState } from 'react'
import type { Post, PostWithMeta, Reaction, ReactionCounts } from '../lib/types.ts'
import { fetchPosts, fetchTopPostsWithCounts } from '../lib/api.ts'
import { getClientId } from '../lib/identity.ts'
import { isWallKey } from '../lib/keys.ts'
import { subscribeToLive, useLiveStatus } from '../lib/live.ts'
import PostForm from './PostForm.tsx'
import PostCard from './PostCard.tsx'
import type { Prompt } from '../prompts.ts'

const EMPTY_COUNTS: ReactionCounts = { been_there: 0, ha: 0, wise: 0 }
const STRIP_LIMIT = 3
const TOP_REFRESH_MS = 5_000
const SAFETY_REFRESH_MS = 30_000
const NEW_POST_FLASH_MS = 2_000
const STRIP_TRUNCATE = 140

interface FeedProps {
  profile: string
  prompts: Prompt[]
}

function totalReactions(counts: ReactionCounts): number {
  return Object.values(counts).reduce((sum, n) => sum + n, 0)
}

function truncate(text: string, max = STRIP_TRUNCATE): string {
  return text.length > max ? `${text.slice(0, max - 1).trim()}…` : text
}

function Feed({ profile, prompts }: FeedProps) {
const [posts, setPosts] = useState<PostWithMeta[]>([])
const [loading, setLoading] = useState(true)
const [error, setError] = useState<string | null>(null)
  const [filterKey, setFilterKey] = useState<string | null>(null)
  const [topPosts, setTopPosts] = useState<PostWithMeta[]>([])
  const [newPostIds, setNewPostIds] = useState<Set<string>>(new Set())

  const postsRef = useRef(posts)
  const filterRef = useRef(filterKey)
  const clientId = getClientId()
  const topRefreshRef = useRef(0)
  const anchors = useRef(new Map<string, HTMLElement>())

  useEffect(() => {
    postsRef.current = posts
    filterRef.current = filterKey
  })

  const load = useCallback(async () => {
    try {
      const data = await fetchPosts({
        promptKey: filterKey === null ? undefined : filterKey,
      })
      setPosts(data.filter((post) => isWallKey(post.prompt_key)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load the feed')
    } finally {
      setLoading(false)
    }
  }, [filterKey])

  const mergeFresh = useCallback(
    (fresh: Post[]) => {
      setPosts((prev) => {
        const visible = fresh.filter((post) => isWallKey(post.prompt_key))
        if (visible.length === 0) {
          return prev
        }
        const byId = new Map(prev.map((p) => [p.id, p]))
        for (const post of visible) {
          const existing = byId.get(post.id)
          byId.set(post.id, {
            ...post,
            reactions: EMPTY_COUNTS,
            replies: existing?.replies ?? [],
          })
        }
        return visible.map((post) => byId.get(post.id)!)
      })
    },
    [],
  )

  const refreshFeed = useCallback(async () => {
    try {
      const data = await fetchPosts({
        promptKey: filterKey === null ? undefined : filterKey,
      })
      mergeFresh(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh the feed')
    }
  }, [filterKey, mergeFresh])

  useEffect(() => {
    ;(async () => {
      await load()
    })()
  }, [load])

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshFeed()
      }
    }, SAFETY_REFRESH_MS)
    return () => clearInterval(timer)
  }, [refreshFeed])

  const markNewArrival = useCallback((id: string) => {
    setNewPostIds((prev) => {
      const next = new Set(prev)
      next.add(id)
      return next
    })
    const timer = setTimeout(() => {
      setNewPostIds((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    }, NEW_POST_FLASH_MS)
    return () => clearTimeout(timer)
  }, [])

  const refreshTopPosts = useCallback(async () => {
    const now = Date.now()
    if (now - topRefreshRef.current < TOP_REFRESH_MS) {
      return
    }
    topRefreshRef.current = now
    try {
      const data = await fetchTopPostsWithCounts(50)
      setTopPosts(
        data
          .filter((post) => isWallKey(post.prompt_key))
          .filter((post) => totalReactions(post.reactions) > 0)
          .sort((a, b) => totalReactions(b.reactions) - totalReactions(a.reactions))
          .slice(0, STRIP_LIMIT),
      )
    } catch {
      // Keep the strip as it was; never surface top-post errors inline.
    }
  }, [])

  useEffect(() => {
    ;(async () => {
      await refreshTopPosts()
    })()
  }, [refreshTopPosts])

  const addPost = useCallback(
    (post: Post) => {
      if (!isWallKey(post.prompt_key)) {
        return
      }
      if (postsRef.current.some((p) => p.id === post.id)) {
        return
      }
      if (filterRef.current !== null && post.prompt_key !== filterRef.current) {
        return
      }
      const entry = { ...post, reactions: EMPTY_COUNTS, replies: [] }
      setPosts((prev) => [entry, ...prev])
      markNewArrival(post.id)
    },
    [markNewArrival],
  )

  const handleCreated = useCallback(
    (post: Post) => {
      addPost(post)
    },
    [addPost],
  )

  const handlePost = useCallback(
    (post: Post) => {
      if (!isWallKey(post.prompt_key)) {
        return
      }
      if (postsRef.current.some((p) => p.id === post.id)) {
        return
      }
      if (post.parent_id) {
        // New reply: surface it under its parent question only if visible.
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id !== post.parent_id) {
              return p
            }
            return { ...p, replies: [...p.replies, post] }
          }),
        )
        return
      }
      addPost(post)
    },
    [addPost],
  )

  const handleReaction = useCallback(
    (reaction: Reaction) => {
      // Ignore my own reactions; they are already counted optimistically.
      if (reaction.client_id === clientId) {
        return
      }
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== reaction.post_id) {
            return p
          }
          return {
            ...p,
            reactions: {
              ...p.reactions,
              [reaction.kind]: (p.reactions[reaction.kind] ?? 0) + 1,
            },
          }
        }),
      )
      refreshTopPosts()
    },
    [clientId, refreshTopPosts],
  )

  const live = useLiveStatus()

  useEffect(() => {
    return subscribeToLive({
      onPost: handlePost,
      onReaction: handleReaction,
    })
  }, [handlePost, handleReaction])

  const scrollToPost = useCallback(
    (id: string) => {
      anchors.current.get(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    },
    [],
  )

  const scrollToForm = useCallback(() => {
    const el = document.getElementById('share-story')
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const labelFor = (key: string) => prompts.find((p) => p.key === key)?.label ?? key

  return (
    <section className="feed">
      <section className="wall-hero">
        <div className="hero-row">
          <div>
            <p className="hero-eyebrow">Decades of experience.</p>
            <h1 className="hero-title">Hard-Won Wisdom</h1>
            <p className="hero-sub">Share a story. Learn from a few.</p>
          </div>
          <button
            type="button"
            className="btn-icon hero-scroll"
            aria-label="Scroll to the share form"
            onClick={scrollToForm}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M5 12h14M12 5l7 7-7 7"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
          </button>
        </div>
      </section>

      <div className="feed-header">
        <span className="feed-count">{posts.length} stories shared</span>
        <span className="live-status">
          <span
            className={`live-dot ${live ? 'live' : 'off'}`}
            role="status"
            aria-label={live ? 'Live' : 'Reconnecting…'}
            aria-hidden={false}
          ></span>
          <span className="live-text">{live ? 'Live' : 'Reconnecting…'}</span>
        </span>
      </div>

      {topPosts.length > 0 && (
        <section className="top-strip">
          <h3 className="strip-title">Most Relatable</h3>
          <div className="strip-cards">
            {topPosts.map((post) => {
              const total = totalReactions(post.reactions)
              return (
                <article
                  key={post.id}
                  className="top-card"
                  onClick={() => scrollToPost(post.id)}
                >
                  <span className="prompt-chip">{labelFor(post.prompt_key)}</span>
                  <div className="top-body">{truncate(post.body)}</div>
                  <span className="top-total">{total} reactions</span>
                </article>
              )
            })}
          </div>
        </section>
      )}

      <PostForm prompts={prompts} profile={profile} onCreated={handleCreated} />
      <div className="filter-bar">
        <button
          className={`chip ${filterKey === null ? 'active' : ''}`}
          onClick={() => setFilterKey(null)}
        >
          All
        </button>
        {prompts.map((p) => (
          <button
            key={p.key}
            className={`chip ${filterKey === p.key ? 'active' : ''}`}
            onClick={() => setFilterKey(p.key)}
          >
            {p.label}
          </button>
        ))}
      </div>
      {error && <div className="banner error">{error}</div>}
      {loading && <p className="feed-loading">Loading stories…</p>}
      {!loading && !error && posts.length === 0 && (
        <div className="feed-empty">
          <p>No stories yet.</p>
          <p>Be the first to share one.</p>
        </div>
      )}
      {!loading && !error && posts.length > 0 && (
        <ul className="feed-list">
          {posts.map((post) => (
            <li
              key={post.id}
              ref={(el) => {
                if (el) {
                  anchors.current.set(post.id, el)
                } else {
                  anchors.current.delete(post.id)
                }
              }}
            >
              <PostCard
                post={post}
                promptLabel={labelFor(post.prompt_key)}
                profile={profile}
                isNew={newPostIds.has(post.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default Feed
