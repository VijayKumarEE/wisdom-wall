import { useCallback, useEffect, useRef, useState } from 'react'
import type { Post, PostWithMeta, ReactionCounts } from '../lib/types.ts'
import { createPost, fetchPosts, fetchKudosForPerson } from '../lib/api.ts'
import { getClientId, getProfile } from '../lib/identity.ts'
import { TEAM } from '../team.ts'
import { relativeTime } from '../lib/format.ts'
import { goToKudos } from '../lib/routing.ts'
import { subscribeToLive } from '../lib/live.ts'
import ReactionBar from './ReactionBar.tsx'

const THEMES: { key: string; label: string }[] = [
  { key: 'taught_me', label: 'Taught me something 🎓' },
  { key: 'bailed_me_out', label: 'Bailed me out 🛟' },
  { key: 'made_me_laugh', label: 'Made me laugh 😄' },
  { key: 'thank_you', label: 'Thank you 🙏' },
]
const MAX_BODY = 300
const COOLDOWN_MS = 10_000
const KUDOS_PREFIX = 'kudos:'
const EMPTY_COUNTS: ReactionCounts = { been_there: 0, ha: 0, wise: 0 }

function isKudosKey(promptKey: string): boolean {
  return promptKey.startsWith(KUDOS_PREFIX)
}

function parseKudosKey(promptKey: string): { recipient: string; theme: string } | null {
  if (!isKudosKey(promptKey)) {
    return null
  }
  const rest = promptKey.slice(KUDOS_PREFIX.length)
  const lastColon = rest.lastIndexOf(':')
  if (lastColon === -1) {
    return null
  }
  return { recipient: rest.slice(0, lastColon), theme: rest.slice(lastColon + 1) }
}

function themeLabel(theme: string): string {
  const found = THEMES.find((t) => t.key === theme)
  return found ? found.label : theme
}

interface KudosProps {
  profile: string | null
  person: string | null
}

export default function Kudos({ profile, person }: KudosProps) {
  const clientId = getClientId()
  const myName = getProfile() ?? ''
  const isInbox = person !== null
  const [posts, setPosts] = useState<PostWithMeta[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [recipient, setRecipient] = useState('')
  const [theme, setTheme] = useState(THEMES[0].key)
  const [body, setBody] = useState('')
  const [anonymous, setAnonymous] = useState(false)
  const [sending, setSending] = useState(false)
  const [cooling, setCooling] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [presenter, setPresenter] = useState(false)

  const postsRef = useRef(posts)
  useEffect(() => {
    postsRef.current = posts
  })

  const recipientOptions = TEAM.filter((t) => t !== myName)

  const insertNewest = (list: PostWithMeta[], post: PostWithMeta): PostWithMeta[] => {
    if (list.some((p) => p.id === post.id)) {
      return list
    }
    return [post, ...list]
  }

  const matches = useCallback(
    (post: Post): boolean => {
      if (!isKudosKey(post.prompt_key)) {
        return false
      }
      if (isInbox) {
        return post.prompt_key.startsWith(`kudos:${person}:`)
      }
      return true
    },
    [isInbox, person],
  )

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        let data: PostWithMeta[]
        if (isInbox) {
          data = await fetchKudosForPerson(person!)
        } else {
          const all = await fetchPosts({})
          data = all.filter((post) => isKudosKey(post.prompt_key))
        }
        if (cancelled) {
          return
        }
        setPosts(data)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load kudos')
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
  }, [isInbox, person])

  useEffect(() => {
    return subscribeToLive({
      onPost: (post) => {
        if (!matches(post)) {
          return
        }
        if (postsRef.current.some((p) => p.id === post.id)) {
          return
        }
        const entry: PostWithMeta = { ...post, reactions: { ...EMPTY_COUNTS }, replies: [] }
        setPosts((prev) => insertNewest(prev, entry))
      },
      onReaction: (reaction) => {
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
      },
    })
  }, [clientId, isInbox, person, matches])

  const disabled =
    sending || cooling || !recipient || body.trim().length === 0 || body.trim().length > MAX_BODY

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setFormError(null)
    setError(null)
    setSending(true)
    try {
      const trimmed = body.trim()
      const post = await createPost({
        promptKey: `kudos:${recipient}:${theme}`,
        body: trimmed,
        displayName: anonymous ? null : profile ?? null,
      })
      setSending(false)
      setCooling(true)
      setTimeout(() => setCooling(false), COOLDOWN_MS)
      setBody('')
      setAnonymous(false)
      const entry: PostWithMeta = {
        ...post,
        reactions: { ...EMPTY_COUNTS },
        replies: [],
      }
      setPosts((prev) => insertNewest(prev, entry))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send kudos. Try again.')
      setSending(false)
    }
  }

  useEffect(() => {
    if (!presenter) {
      return
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPresenter(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [presenter])

  const recipientCounts = useCallback(() => {
    const counts = new Map<string, number>()
    for (const post of posts) {
      const parsed = parseKudosKey(post.prompt_key)
      if (parsed) {
        counts.set(parsed.recipient, (counts.get(parsed.recipient) ?? 0) + 1)
      }
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [posts])

  return (
    <section className={`kudos ${presenter ? 'kudos-presenter' : ''}`}>
      {isInbox ? (
        <>
          <h1 className="kudos-page-title">Kudos for {person}</h1>
          <p className="kudos-inbox-count">{posts.length} kudos received</p>
          {!presenter && (
            <button
              type="button"
              className="presenter-toggle"
              onClick={() => setPresenter(true)}
              aria-pressed={false}
            >
              Presenter mode
            </button>
          )}
        </>
      ) : (
        <>
          <p className="kudos-banner">
            Friday three: think of three people who helped you this week and send them a kudos.
          </p>

          <div className="kudos-picker">
            <label htmlFor="kudos-person-picker" className="kudos-picker-label">
              Jump to inbox
            </label>
            <select
              id="kudos-person-picker"
              className="person-select"
              value=""
              onChange={(event) => {
                const value = event.target.value
                if (value) {
                  goToKudos(value)
                }
              }}
            >
              <option value="">Select a person</option>
              {TEAM.map((member) => (
                <option key={member} value={member}>
                  {member}
                </option>
              ))}
            </select>
          </div>

          {!presenter && (
            <form className="post-form kudos-form" onSubmit={handleSubmit}>
              <h3 className="form-title">Send kudos</h3>
              <div className="field">
                <label className="field-label">To</label>
                <select
                  className="prompt-select"
                  value={recipient}
                  onChange={(event) => setRecipient(event.target.value)}
                >
                  <option value="">Select a person</option>
                  {recipientOptions.map((member) => (
                    <option key={member} value={member}>
                      {member}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="field-label">Theme</label>
                <div className="theme-chips">
                  {THEMES.map((t) => {
                    const active = theme === t.key
                    return (
                      <button
                        key={t.key}
                        type="button"
                        className={`theme-chip ${active ? 'active' : ''}`}
                        onClick={() => setTheme(t.key)}
                        aria-pressed={active}
                      >
                        {t.label}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="field">
                <label className="field-label">Message</label>
                <textarea
                  className="story-text"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  rows={4}
                  maxLength={MAX_BODY}
                  placeholder="What did they do that helped you?"
                />
                <span className="counter">{body.length} / {MAX_BODY}</span>
              </div>
              <div className="field toggle-field">
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={anonymous}
                    onChange={(event) => setAnonymous(event.target.checked)}
                  />
                  Post anonymously
                </label>
              </div>
              {formError && <div className="banner error">{formError}</div>}
              {error && <div className="banner error">{error}</div>}
              <button type="submit" className="post-button" disabled={disabled}>
                {sending ? 'Sending…' : cooling ? 'Sent! Send again in 10 seconds' : 'Send kudos'}
              </button>
              <p className="disclaimer">No confidential company or client details, please.</p>
            </form>
          )}

          <div className="kudos-strip">
            <h3 className="kudos-strip-title">Who has received kudos</h3>
            <div className="kudos-strip-list">
              {recipientCounts().map(({ name, count }) => (
                <span key={name} className="kudos-strip-pill">
                  {name} ({count})
                </span>
              ))}
              {recipientCounts().length === 0 && <p className="kudos-strip-empty">No kudos yet.</p>}
            </div>
          </div>
        </>
      )}

      {!loading && !error && posts.length === 0 && (
        <p className="kudos-empty">
          {isInbox ? 'No kudos received yet.' : 'No kudos yet.'}
        </p>
      )}

      {!loading && !error && posts.length > 0 && (
        <ul className="kudos-list">
          {posts.map((post) => {
            const parsed = parseKudosKey(post.prompt_key)
            return (
              <li key={post.id}>
                <article className={`kudos-card ${presenter ? 'kudos-card--presenter' : ''}`}>
                  <div className="kudos-head">
                    <span className="kudos-to">
                      To {parsed?.recipient ?? post.prompt_key} ·{' '}
                      {parsed ? themeLabel(parsed.theme) : ''}
                    </span>
                    <span className="kudos-time">{relativeTime(post.created_at)}</span>
                  </div>
                  <div className="kudos-body">{post.body}</div>
                  <div className="kudos-from">
                    From {post.display_name ?? 'Anonymous'}
                  </div>
                  <div className="kudos-reactions">
                    <ReactionBar postId={post.id} counts={post.reactions} />
                  </div>
                </article>
              </li>
            )
          })}
        </ul>
      )}

      {error && !loading && <div className="banner error">{error}</div>}
      {loading && <p className="feed-loading">Loading kudos…</p>}
    </section>
  )
}
