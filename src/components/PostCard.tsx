import { useEffect, useState } from 'react'
import type { Post, PostWithMeta, ReactionCounts } from '../lib/types.ts'
import { createPost, fetchReplies } from '../lib/api.ts'
import { relativeTime } from '../lib/format.ts'
import ReactionBar from './ReactionBar.tsx'

interface PostCardProps {
  post: PostWithMeta
  promptLabel: string
  profile: string
  isNew?: boolean
}

function PostCard({ post, promptLabel, profile, isNew }: PostCardProps) {
  const [replyOpen, setReplyOpen] = useState(false)
  const [replies, setReplies] = useState<Post[]>(post.replies ?? [])
  const [repliesLoading, setRepliesLoading] = useState(false)
  const [repliesError, setRepliesError] = useState<string | null>(null)
  const [replyBody, setReplyBody] = useState('')
  const [replyAnon, setReplyAnon] = useState(false)
  const [sending, setSending] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [flash, setFlash] = useState(false)

  const emptyCounts: ReactionCounts = { been_there: 0, ha: 0, wise: 0 }

  const loadReplies = async () => {
    setRepliesLoading(true)
    setRepliesError(null)
    try {
      const data = await fetchReplies(post.id)
      setReplies(data)
    } catch (err) {
      setRepliesError(err instanceof Error ? err.message : 'Failed to load replies')
    } finally {
      setRepliesLoading(false)
    }
  }

  // Merge live-added replies arriving via the parent post's `replies` prop.
  useEffect(() => {
    setReplies((prev) => {
      const ids = new Set(prev.map((r) => r.id))
      const incoming = (post.replies ?? []).filter((r) => !ids.has(r.id))
      return incoming.length > 0 ? [...prev, ...incoming] : prev
    })
  }, [post.replies])

  useEffect(() => {
    if (!isNew) return
    setFlash(true)
    const timer = setTimeout(() => setFlash(false), 2000)
    return () => clearTimeout(timer)
  }, [isNew])

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setSending(true)
    try {
      const created = await createPost({
        promptKey: post.prompt_key,
        body: replyBody.trim(),
        displayName: replyAnon ? null : profile,
        parentId: post.id,
      })
      setReplies((prev) => [...prev, created])
      setReplyBody('')
      setReplyAnon(false)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to post reply. Try again.')
    } finally {
      setSending(false)
    }
  }

  const isVeteran = post.prompt_key === 'ask_veteran'

  return (
    <article className={`post-card ${flash ? 'new-post' : ''}`}>
      <div className="post-head">
        <span className="prompt-chip">{promptLabel}</span>
        <span className="post-time">{relativeTime(post.created_at)}</span>
      </div>
      <div className="post-body">{post.body}</div>
      <div className="reactions">
        <ReactionBar postId={post.id} counts={post.reactions} />
      </div>
      <div className="post-foot">
        <span className="post-author">{post.display_name ?? 'Anonymous'}</span>
        {isVeteran && (
          <button
            type="button"
            className="reply-toggle"
            onClick={() => {
              setReplyOpen((open) => {
                if (!open) loadReplies()
                return !open
              })
            }}
          >
            {replyOpen ? 'Hide replies' : 'Reply'}
          </button>
        )}
      </div>
      {replyOpen && (
        <section className="reply-section">
          {repliesError && <div className="banner error">{repliesError}</div>}
          {repliesLoading && <p className="replies-loading">Loading replies…</p>}
          {!repliesLoading && !repliesError && replies.length === 0 && (
            <p className="replies-empty">No replies yet.</p>
          )}
          <ul className="replies-list">
            {replies.map((r) => (
              <li key={r.id} className="reply">
                <p className="reply-body">{r.body}</p>
                <div className="reactions">
                  <ReactionBar postId={r.id} counts={emptyCounts} />
                </div>
                <p className="reply-meta">
                  {r.display_name ?? 'Anonymous'} · {relativeTime(r.created_at)}
                </p>
              </li>
            ))}
          </ul>
          <form className="reply-form" onSubmit={handleReplySubmit}>
            <textarea
              className="reply-text"
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Write a reply…"
            />
            <label className="toggle">
              <input
                type="checkbox"
                checked={replyAnon}
                onChange={(e) => setReplyAnon(e.target.checked)}
              />
              Post anonymously
            </label>
            {formError && <div className="banner error small">{formError}</div>}
            <button
              type="submit"
              className="reply-submit"
              disabled={sending || replyBody.trim().length === 0}
            >
              {sending ? 'Sending…' : 'Post reply'}
            </button>
          </form>
        </section>
      )}
    </article>
  )
}

export default PostCard
