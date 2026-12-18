import { useState, type FormEvent } from 'react'

const CODE_CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

function createRoomCode(): string {
  const values = new Uint32Array(4)
  crypto.getRandomValues(values)
  return Array.from(values, (value) => CODE_CHARACTERS[value % CODE_CHARACTERS.length]).join('')
}

export default function DrawLobby() {
  const [joinCode, setJoinCode] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleCreate = () => {
    window.location.hash = `#/draw/${createRoomCode()}`
  }

  const handleJoin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const code = joinCode.trim().toUpperCase()
    if (!/^[A-Z]{4}$/.test(code)) {
      setError('Enter a 4-letter room code, like ABCD.')
      return
    }
    setError(null)
    window.location.hash = `#/draw/${code}`
  }

  return (
    <section className="draw-lobby">
      <div className="draw-lobby-card">
        <p className="draw-eyebrow">Multiplayer drawing</p>
        <h2>Draw &amp; Guess</h2>
        <p className="draw-lobby-text">
          Pick a word, draw it, and race to guess. No account needed — just share a room code.
        </p>

        <button type="button" className="draw-primary draw-big" onClick={handleCreate}>
          Create room
        </button>

        <div className="draw-join">
          <h3 className="draw-join-title">Or join a room</h3>
          <form className="draw-join-form" onSubmit={handleJoin}>
            <label htmlFor="join-room" className="visually-hidden">
              Room code
            </label>
            <input
              id="join-room"
              className="draw-join-input"
              value={joinCode}
              onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
              placeholder="ABCD"
              maxLength={4}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
            />
            <button type="submit" className="draw-secondary">
              Join room
            </button>
          </form>
          {error ? <p className="draw-error">{error}</p> : null}
        </div>

        <p className="draw-lobby-hint">
          Codes are four letters. Open the link in a second window or on another device to play together.
        </p>
      </div>
    </section>
  )
}