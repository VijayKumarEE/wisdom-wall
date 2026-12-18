import { useState } from 'react'
import type { Post } from '../lib/types.ts'
import { createPost } from '../lib/api.ts'
import type { Prompt } from '../prompts.ts'

interface PostFormProps {
  prompts: Prompt[]
  profile: string
  onCreated: (post: Post) => void
}

function PostForm({ prompts, profile, onCreated }: PostFormProps) {
  const [promptKey, setPromptKey] = useState(prompts[0]?.key ?? '')
  const [body, setBody] = useState('')
  const [anonymous, setAnonymous] = useState(false)
  const [sending, setSending] = useState(false)
  const [cooling, setCooling] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const disabled = sending || cooling || body.trim().length === 0 || body.trim().length > 500

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSending(true)
    try {
      const post = await createPost({
        promptKey,
        body: body.trim(),
        displayName: anonymous ? null : profile,
      })
      setSending(false)
      setCooling(true)
      setTimeout(() => setCooling(false), 10_000)
      setBody('')
      setAnonymous(false)
      onCreated(post)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post. Please try again.')
      setSending(false)
    }
  }

  return (
    <form className="post-form" id="share-story" onSubmit={handleSubmit}>
      <h3 className="form-title">Share a story</h3>
      <div className="field">
        <label className="field-label">Prompt</label>
        <select className="prompt-select" value={promptKey} onChange={(e) => setPromptKey(e.target.value)}>
          {prompts.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label className="field-label">Your story</label>
        <textarea
          className="story-text"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={5}
          maxLength={500}
          placeholder="Write what you learned the hard way…"
        />
        <span className="counter">{body.length} / 500</span>
      </div>
      <div className="field toggle-field">
        <label className="toggle">
          <input
            type="checkbox"
            checked={anonymous}
            onChange={(e) => setAnonymous(e.target.checked)}
          />
          Post anonymously
        </label>
      </div>
      {error && <div className="banner error">{error}</div>}
      <button type="submit" className="post-button" disabled={disabled}>
        {sending ? 'Posting…' : cooling ? 'Posted! Post again in 10 seconds' : 'Post story'}
      </button>
      <p className="disclaimer">No confidential company or client details, please.</p>
    </form>
  )
}

export default PostForm
