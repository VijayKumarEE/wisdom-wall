import { useState, useEffect, useCallback } from 'react'
import type { Post, ReactionCounts } from '../lib/types.ts'
import { fetchPosts } from '../lib/api.ts'
import PostForm from './PostForm.tsx'
import PostCard from './PostCard.tsx'
import type { Prompt } from '../prompts.ts'

const EMPTY_COUNTS: ReactionCounts = { been_there: 0, ha: 0, wise: 0 }

interface FeedProps {
  profile: string
  prompts: Prompt[]
}

function Feed({ profile, prompts }: FeedProps) {
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filterKey, setFilterKey] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchPosts({
        promptKey: filterKey === null ? undefined : filterKey,
      })
      setPosts(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load the feed')
    } finally {
      setLoading(false)
    }
  }, [filterKey])

  useEffect(() => {
    load()
  }, [load])

  const handleCreated = useCallback((post: Post) => {
    setPosts((prev) => [{ ...post, reactions: EMPTY_COUNTS, replies: [] }, ...prev])
  }, [])

  const labelFor = (key: string) => prompts.find((p) => p.key === key)?.label ?? key

  return (
    <section className="feed">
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
            <li key={post.id}>
              <PostCard post={post} promptLabel={labelFor(post.prompt_key)} profile={profile} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default Feed
