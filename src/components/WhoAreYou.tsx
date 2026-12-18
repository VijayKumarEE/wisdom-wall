import { useState } from 'react'

export interface WhoAreYouProps {
  team: string[]
  onSave: (name: string) => void
  onClose?: () => void
}

function WhoAreYou({ team, onSave, onClose }: WhoAreYouProps) {
  const [selection, setSelection] = useState<string | null>(null)
  const [guestName, setGuestName] = useState('')

  const isGuest = selection === 'Guest'
  const name = (isGuest ? guestName : selection ?? '').trim()

  const handleSave = () => {
    if (!name) return
    onSave(name)
  }

  return (
    <section className="who-are-you">
      <h2>Who are you?</h2>
      <p className="who-sub">Pick your name so your stories are signed.</p>
      <select
        className="name-select"
        value={selection ?? ''}
        onChange={(e) => setSelection(e.target.value)}
      >
        <option value="">Select a name</option>
        {team.map((member) => (
          <option key={member} value={member}>{member}</option>
        ))}
        <option value="Guest">Guest</option>
      </select>
      {isGuest && (
        <input
          className="guest-input"
          type="text"
          value={guestName}
          onChange={(e) => setGuestName(e.target.value)}
          maxLength={40}
          placeholder="Your name"
        />
      )}
      <div className="who-actions">
        <button type="button" className="who-cancel" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="who-save" disabled={!name} onClick={handleSave}>
          Save
        </button>
      </div>
    </section>
  )
}

export default WhoAreYou
