import { useState, type ChangeEvent, type FormEvent } from 'react'
import type { Post } from '../lib/types.ts'
import { createPost } from '../lib/api.ts'

const MAX_LENGTH = 300

interface SpotlightNoteFormProps {
  promptKey: string
  profile: string | null
  onCreated: (post: Post) => void
}

function SpotlightNoteForm({ promptKey, profile, onCreated }: SpotlightNoteFormProps) {
  const [body, setBody] = useState('')
  const [anonymous, setAnonymous] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const tooLong = body.length > MAX_LENGTH

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = body.trim()
    if (!trimmed) {
      return
    }
    if (trimmed.length > MAX_LENGTH) {
      setError(`Note must be ${MAX_LENGTH} characters or fewer`)
      return
    }
    setError(null)
    setSending(true)
    try {
      const post = await createPost({
        promptKey,
        body: trimmed,
        displayName: anonymous ? null : profile,
      })
      setBody('')
      onCreated(post)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post. Try again.')
    } finally {
      setSending(false)
    }
  }

  const handleBodyChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setBody(event.target.value)
  }

  const handleAnonymousChange = (event: ChangeEvent<HTMLInputElement>) => {
    setAnonymous(event.target.checked)
  }

  return (
    <form className="post-form spotlight-note-form" onSubmit={handleSubmit}>
      <h3 className="form-title">Add a note</h3>
      <div className="field">
        <label className="field-label" htmlFor={`spotlight-note-${promptKey}`}>
          Your note
        </label>
        <textarea
          id={`spotlight-note-${promptKey}`}
          className="story-text"
          value={body}
          onChange={handleBodyChange}
          rows={4}
          maxLength={MAX_LENGTH}
          placeholder="Write a kind, specific note…"
        />
        <span className="counter">
          {body.length} / {MAX_LENGTH}
        </span>
      </div>
      <div className="field toggle-field">
        <label className="toggle">
          <input
            type="checkbox"
            checked={anonymous}
            onChange={handleAnonymousChange}
          />
          Post anonymously
        </label>
      </div>
      {error && <div className="banner error">{error}</div>}
      <button
        type="submit"
        className="post-button"
        disabled={sending || tooLong || body.trim().length === 0}
      >
        {sending ? 'Posting…' : 'Post note'}
      </button>
    </form>
  )
}

export default SpotlightNoteForm