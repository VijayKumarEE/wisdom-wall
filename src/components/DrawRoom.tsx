import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase.ts'
import {
  newId,
  normalizeGuess,
  type ClearPayload,
  type CorrectPayload,
  type DrawPoint,
  type DrawStroke,
  type DrawTool,
  type GuessPayload,
  type RevealPayload,
  type RoundPayload,
  type StrokePayload,
  type SyncPayload,
  type UndoPayload,
} from '../lib/drawTypes.ts'
import { WORDS } from '../lib/words.ts'
import { DrawCanvas } from './DrawCanvas.tsx'

const ROUND_SECONDS = 90

const COLORS = [
  { value: '#2b2b2b', label: 'Ink' },
  { value: '#c25444', label: 'Red' },
  { value: '#2f6fa8', label: 'Blue' },
  { value: '#3f8f5b', label: 'Green' },
  { value: '#d18b2c', label: 'Orange' },
  { value: '#7a5aa8', label: 'Purple' },
]

const BRUSH_SIZES = [6, 14, 26]

interface PresenceMember {
  clientId: string
  name: string
}

interface ActiveRound {
  roundId: string
  drawer: string
  length: number
  startTime: number
  word: string | null
}

interface ResultState {
  kind: 'correct' | 'timeout' | 'giveUp'
  name?: string
  word: string
  roundId: string
}

interface DrawRoomProps {
  room: string
  name: string
}

function formatTime(milliseconds: number): string {
  const totalSeconds = Math.ceil(milliseconds / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

export default function DrawRoom({ room, name }: DrawRoomProps) {
  const [clientId] = useState(() => newId())
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const stateRef = useRef({
    round: null as ActiveRound | null,
    strokes: [] as DrawStroke[],
    phase: 'waiting' as 'waiting' | 'drawing' | 'revealed',
    correctThisRound: null as string | null,
    result: null as ResultState | null,
    scores: {} as Record<string, number>,
  })

  const [phase, setPhase] = useState<'waiting' | 'drawing' | 'revealed'>('waiting')
  const [round, setRound] = useState<ActiveRound | null>(null)
  const [strokes, setStrokes] = useState<DrawStroke[]>([])
  const [guesses, setGuesses] = useState<GuessPayload[]>([])
  const [scores, setScores] = useState<Record<string, number>>({})
  const [correctThisRound, setCorrectThisRound] = useState<string | null>(null)
  const [result, setResult] = useState<ResultState | null>(null)
  const [players, setPlayers] = useState<PresenceMember[]>([])
  const [connected, setConnected] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [tool, setTool] = useState<DrawTool>('draw')
  const [color, setColor] = useState(COLORS[0].value)
  const [sizeIndex, setSizeIndex] = useState(1)
  const [guess, setGuess] = useState('')
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')

  const scoresRef = useRef(scores)
  const correctRef = useRef<string | null>(null)

  useEffect(() => {
    scoresRef.current = scores
    correctRef.current = correctThisRound
    stateRef.current = {
      round,
      strokes,
      phase,
      correctThisRound,
      result,
      scores,
    }
  })

  const applyCorrect = useCallback((guesser: string, word: string, roundId: string, notify: boolean) => {
    const current = stateRef.current
    if (current.phase !== 'drawing') return
    if (current.round?.roundId !== roundId) return
    if (correctRef.current) return
    const drawer = current.round.drawer
    correctRef.current = guesser
    setCorrectThisRound(guesser)
    const nextScores: Record<string, number> = {
      ...scoresRef.current,
      [guesser]: (scoresRef.current[guesser] ?? 0) + 1,
      [drawer]: (scoresRef.current[drawer] ?? 0) + 1,
    }
    scoresRef.current = nextScores
    setScores(nextScores)
    setResult({ kind: 'correct', name: guesser, word, roundId })
    setPhase('revealed')
    if (notify) {
      channelRef.current?.send({
        type: 'broadcast',
        event: 'correct',
        payload: { name: guesser, roundId, word } satisfies CorrectPayload,
      })
    }
  }, [])

  const startRound = useCallback(() => {
    const word = WORDS[Math.floor(Math.random() * WORDS.length)]
    const roundId = newId()
    const startTime = Date.now()
    correctRef.current = null
    setCorrectThisRound(null)
    setRound({ roundId, drawer: name, length: word.length, startTime, word })
    setStrokes([])
    setGuesses([])
    setResult(null)
    setPhase('drawing')
    setNow(Date.now())
    channelRef.current?.send({
      type: 'broadcast',
      event: 'round',
      payload: { drawer: name, length: word.length, roundId, startTime } satisfies RoundPayload,
    })
  }, [name])

  const revealRound = useCallback(
    (reason: 'timeout' | 'giveUp') => {
      const current = stateRef.current
      if (current.phase !== 'drawing') return
      if (current.round?.drawer !== name) return
      const word = current.round.word
      if (!word) return
      const roundId = current.round.roundId
      setResult({ kind: reason, word, roundId })
      setPhase('revealed')
      channelRef.current?.send({
        type: 'broadcast',
        event: 'reveal',
        payload: { word, roundId, reason } satisfies RevealPayload,
      })
    },
    [name],
  )

  useEffect(() => {
    const channel = supabase.channel(`draw-${room}`, {
      config: { broadcast: { self: false } },
    })
    channelRef.current = channel

    channel
      .on('broadcast', { event: 'round' }, (payload) => {
        const incoming = payload.payload as RoundPayload
        const current = stateRef.current
        if (incoming.roundId === current.round?.roundId) return
        setNow(Date.now())
        setRound({
          roundId: incoming.roundId,
          drawer: incoming.drawer,
          length: incoming.length,
          startTime: incoming.startTime,
          word: null,
        })
        setStrokes([])
        setGuesses([])
        setCorrectThisRound(null)
        correctRef.current = null
        setResult(null)
        setPhase('drawing')
      })
      .on('broadcast', { event: 'stroke' }, (payload) => {
        const incoming = payload.payload as StrokePayload
        setStrokes((previous) => {
          const existing = previous.find((stroke) => stroke.id === incoming.id)
          if (!existing) {
            return [
              ...previous,
              {
                id: incoming.id,
                color: incoming.color,
                width: incoming.width,
                points: incoming.points.map((point) => ({ ...point })),
              },
            ]
          }
          const last = existing.points[existing.points.length - 1]
          const first = incoming.points[0]
          const newPoints =
            last && first && last.x === first.x && last.y === first.y
              ? incoming.points.slice(1)
              : incoming.points
          if (newPoints.length === 0) return previous
          return previous.map((stroke) =>
            stroke.id === incoming.id
              ? { ...stroke, points: [...stroke.points, ...newPoints] }
              : stroke,
          )
        })
      })
      .on('broadcast', { event: 'clear' }, (payload) => {
        const incoming = payload.payload as { roundId?: string }
        if (incoming?.roundId && incoming.roundId !== stateRef.current.round?.roundId) return
        setStrokes([])
      })
      .on('broadcast', { event: 'undo' }, (payload) => {
        const incoming = payload.payload as { id: string; roundId?: string }
        if (incoming?.roundId && incoming.roundId !== stateRef.current.round?.roundId) return
        setStrokes((previous) => previous.filter((stroke) => stroke.id !== incoming.id))
      })
      .on('broadcast', { event: 'guess' }, (payload) => {
        const incoming = payload.payload as GuessPayload
        const current = stateRef.current
        if (current.phase !== 'drawing' || current.round?.roundId !== incoming.roundId) return
        setGuesses((previous) =>
          previous.some((guess) => guess.id === incoming.id) ? previous : [...previous, incoming],
        )
        if (current.round.drawer === name) {
          const word = current.round.word
          if (word && normalizeGuess(incoming.text) === normalizeGuess(word)) {
            applyCorrect(incoming.name, word, incoming.roundId, true)
          }
        }
      })
      .on('broadcast', { event: 'correct' }, (payload) => {
        const incoming = payload.payload as CorrectPayload
        applyCorrect(incoming.name, incoming.word, incoming.roundId, false)
      })
      .on('broadcast', { event: 'reveal' }, (payload) => {
        const incoming = payload.payload as RevealPayload
        const current = stateRef.current
        if (current.phase !== 'drawing' || current.round?.roundId !== incoming.roundId) return
        setResult({ kind: incoming.reason, word: incoming.word, roundId: incoming.roundId })
        setPhase('revealed')
      })
      .on('broadcast', { event: 'sync-request' }, () => {
        const current = stateRef.current
        if (current.round?.drawer !== name) return
        const sync: SyncPayload = {
          roundId: current.round.roundId,
          length: current.round.length,
          drawer: current.round.drawer,
          startTime: current.round.startTime,
          strokes: current.strokes,
        }
        channel.send({ type: 'broadcast', event: 'sync', payload: sync })
      })
      .on('broadcast', { event: 'sync' }, (payload) => {
        const incoming = payload.payload as SyncPayload
        const current = stateRef.current
        if (incoming.roundId === null) {
          if (current.round === null) {
            setRound(null)
            setStrokes([])
            setGuesses([])
            setCorrectThisRound(null)
            correctRef.current = null
            setResult(null)
            setPhase('waiting')
          }
          return
        }
        if (current.round && current.round.roundId !== incoming.roundId) return
        setNow(Date.now())
        setRound({
          roundId: incoming.roundId,
          drawer: incoming.drawer ?? name,
          length: incoming.length,
          startTime: incoming.startTime ?? Date.now(),
          word: null,
        })
        setStrokes(
          incoming.strokes.map((stroke) => ({
            ...stroke,
            points: stroke.points.map((point) => ({ ...point })),
          })),
        )
        setGuesses([])
        setCorrectThisRound(null)
        correctRef.current = null
        setResult(null)
        setPhase('drawing')
      })
      .on('presence', { event: 'sync' }, () => {
        const presence = channel.presenceState() as Record<string, PresenceMember[]>
        const members = new Map<string, PresenceMember>()
        for (const entries of Object.values(presence)) {
          for (const member of entries) {
            if (member?.clientId && member?.name) {
              members.set(member.clientId, member)
            }
          }
        }
        setPlayers(Array.from(members.values()))
      })

    channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        setConnected(true)
        void channel.track({ clientId, name })
        channel.send({ type: 'broadcast', event: 'sync-request', payload: {} })
      } else {
        setConnected(false)
      }
    })

    return () => {
      channelRef.current = null
      void channel.unsubscribe()
    }
  }, [room, name, applyCorrect, clientId])

  useEffect(() => {
    if (phase !== 'drawing' || !round) return
    const interval = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(interval)
  }, [phase, round])

  useEffect(() => {
    if (phase !== 'drawing' || !round || round.drawer !== name) return
    const delay = Math.max(0, round.startTime + ROUND_SECONDS * 1000 - Date.now())
    const timer = window.setTimeout(() => revealRound('timeout'), delay)
    return () => window.clearTimeout(timer)
  }, [phase, round, name, revealRound])

  const isDrawer = round?.drawer === name && phase === 'drawing'
  const remainingMs = round ? Math.max(0, round.startTime + ROUND_SECONDS * 1000 - now) : 0
  const blanks = round
    ? Array.from({ length: round.length }, () => '_').join(' ')
    : ''

  const sortedPlayers = [...players].sort((a, b) => {
    const difference = (scores[b.name] ?? 0) - (scores[a.name] ?? 0)
    if (difference !== 0) return difference
    return a.name.localeCompare(b.name)
  })

  const statusText =
    phase === 'waiting'
      ? 'Waiting for someone to draw…'
      : isDrawer
        ? 'You are the drawer'
        : round
          ? `${round.drawer} is drawing`
          : ''

  const resultMessage = result
    ? result.kind === 'correct'
      ? `${result.name} got it! The word was ${result.word}`
      : result.kind === 'timeout'
        ? `Time's up! The word was ${result.word}`
        : `${round?.drawer ?? 'The drawer'} gave up. The word was ${result.word}`
    : ''

  const handleCopyInvite = async () => {
    const link = `${window.location.href.split('#')[0]}#/draw/${room}`
    try {
      await navigator.clipboard.writeText(link)
      setCopyState('copied')
    } catch {
      const holder = document.createElement('textarea')
      holder.value = link
      holder.setAttribute('readonly', '')
      holder.style.position = 'fixed'
      holder.style.opacity = '0'
      document.body.appendChild(holder)
      holder.select()
      let succeeded = false
      try {
        succeeded = document.execCommand('copy')
      } catch {
        succeeded = false
      }
      holder.remove()
      setCopyState(succeeded ? 'copied' : 'error')
    }
    window.setTimeout(() => setCopyState('idle'), 2500)
  }

  const handleStrokeBatch = (
    id: string,
    strokeColor: string,
    strokeWidth: number,
    points: DrawPoint[],
  ) => {
    channelRef.current?.send({
      type: 'broadcast',
      event: 'stroke',
      payload: { id, color: strokeColor, width: strokeWidth, points } satisfies StrokePayload,
    })
  }

  const handleStrokeEnd = (
    id: string,
    strokeColor: string,
    strokeWidth: number,
    points: DrawPoint[],
  ) => {
    setStrokes((previous) =>
      previous.some((stroke) => stroke.id === id)
        ? previous
        : [...previous, { id: id, color: strokeColor, width: strokeWidth, points }],
    )
  }

  const handleClear = () => {
    setStrokes([])
    const current = stateRef.current
    if (current.round) {
      channelRef.current?.send({
        type: 'broadcast',
        event: 'clear',
        payload: { roundId: current.round.roundId } satisfies ClearPayload,
      })
    }
  }

  const handleUndo = () => {
    const current = stateRef.current
    if (!current.round || current.strokes.length === 0) return
    const last = current.strokes[current.strokes.length - 1]
    setStrokes((previous) => previous.filter((stroke) => stroke.id !== last.id))
    channelRef.current?.send({
      type: 'broadcast',
      event: 'undo',
      payload: { id: last.id, roundId: current.round.roundId } satisfies UndoPayload,
    })
  }

  const handleGuessSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const current = stateRef.current
    if (current.phase !== 'drawing' || !current.round) return
    if (current.round.drawer === name) return
    const text = guess.trim()
    if (!text) return
    const entry: GuessPayload = {
      name,
      text,
      id: newId(),
      roundId: current.round.roundId,
    }
    setGuesses((previous) =>
      previous.some((guess) => guess.id === entry.id) ? previous : [...previous, entry],
    )
    setGuess('')
    channelRef.current?.send({
      type: 'broadcast',
      event: 'guess',
      payload: entry,
    })
  }

  return (
    <section className="draw-page">
      <header className="draw-room-header">
        <div className="draw-room-heading">
          <h2 className="draw-room-title">Draw &amp; Guess</h2>
          <span className="draw-room-code">{room}</span>
          <button type="button" className="draw-secondary" onClick={handleCopyInvite}>
            {copyState === 'copied' ? 'Invite copied!' : copyState === 'error' ? 'Copy failed' : 'Copy invite link'}
          </button>
          <span className={`draw-connection ${connected ? 'is-connected' : ''}`}>
            <span className="draw-connection-dot" aria-hidden="true" />
            {connected ? 'Connected' : 'Connecting…'}
          </span>
        </div>
        <a className="draw-leave" href="#/draw">
          Leave room
        </a>
      </header>

      <div className="draw-layout">
        <div className="draw-main">
          <div className="draw-round-bar">
            <span className="draw-round-status">{statusText}</span>
            <span
              className={`draw-timer ${phase === 'drawing' && remainingMs <= 15000 ? 'is-urgent' : ''}`}
            >
              {round ? `Time ${formatTime(remainingMs)}` : 'Ready when you are'}
            </span>
          </div>

          {phase === 'revealed' && result ? (
            <div className={`draw-result draw-result-${result.kind}`} role="status">
              {resultMessage}
            </div>
          ) : null}

          <div className="draw-word-line">
            {isDrawer && round?.word ? (
              <span className="draw-secret-word">Your word: {round.word}</span>
            ) : round ? (
              <span className="draw-masked-word">{blanks}</span>
            ) : (
              <span className="draw-masked-word is-empty">No round yet</span>
            )}
          </div>

          <div className="draw-canvas-shell">
            <DrawCanvas
              key={round?.roundId ?? 'waiting'}
              strokes={strokes}
              interactive={isDrawer}
              color={color}
              width={BRUSH_SIZES[sizeIndex]}
              tool={tool}
              onBatch={handleStrokeBatch}
              onEnd={handleStrokeEnd}
            />
            {isDrawer && phase === 'drawing' ? (
              <div className="draw-toolbar">
                <div className="draw-tool-group">
                  <span className="draw-tool-label">Colour</span>
                  <div className="draw-colors" role="group" aria-label="Colour">
                    {COLORS.map((swatch) => (
                      <button
                        key={swatch.value}
                        type="button"
                        className={`draw-swatch ${color === swatch.value && tool === 'draw' ? 'is-active' : ''}`}
                        style={{ backgroundColor: swatch.value }}
                        onClick={() => {
                          setColor(swatch.value)
                          setTool('draw')
                        }}
                        aria-label={swatch.label}
                        aria-pressed={color === swatch.value && tool === 'draw'}
                      />
                    ))}
                  </div>
                </div>

                <div className="draw-tool-group">
                  <span className="draw-tool-label">Brush</span>
                  <div className="draw-sizes" role="group" aria-label="Brush size">
                    {BRUSH_SIZES.map((size, index) => (
                      <button
                        key={size}
                        type="button"
                        className={`draw-size-button ${sizeIndex === index ? 'is-active' : ''}`}
                        onClick={() => setSizeIndex(index)}
                        aria-label={`Brush size ${index + 1}`}
                        aria-pressed={sizeIndex === index}
                      >
                        <span
                          style={{
                            width: size + 4,
                            height: size + 4,
                            borderRadius: '50%',
                          }}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="draw-tool-group">
                  <span className="draw-tool-label">Tool</span>
                  <div className="draw-tools">
                    <button
                      type="button"
                      className={`draw-toggle ${tool === 'draw' ? 'is-active' : ''}`}
                      onClick={() => setTool('draw')}
                      aria-pressed={tool === 'draw'}
                    >
                      Draw
                    </button>
                    <button
                      type="button"
                      className={`draw-toggle ${tool === 'eraser' ? 'is-active' : ''}`}
                      onClick={() => setTool('eraser')}
                      aria-pressed={tool === 'eraser'}
                    >
                      Eraser
                    </button>
                  </div>
                  <button
                    type="button"
                    className="draw-secondary"
                    onClick={handleUndo}
                    disabled={strokes.length === 0}
                  >
                    Undo last stroke
                  </button>
                  <button type="button" className="draw-secondary" onClick={handleClear}>
                    Clear
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className="draw-actions">
            {phase === 'waiting' || phase === 'revealed' ? (
              <button type="button" className="draw-primary draw-big" onClick={startRound}>
                I'll draw
              </button>
            ) : isDrawer ? (
              <div className="draw-drawer-note">
                You're the drawer. Guesses appear in the list as they arrive.
              </div>
            ) : remainingMs <= 0 ? (
              <div className="draw-drawer-note">
                Time's up — waiting for the drawer to reveal the word.
              </div>
            ) : (
              <div className="draw-play-row">
                <form className="draw-guess-form" onSubmit={handleGuessSubmit}>
                  <label htmlFor="guess-input" className="visually-hidden">
                    Your guess
                  </label>
                  <input
                    id="guess-input"
                    className="draw-guess-input"
                    value={guess}
                    onChange={(event) => setGuess(event.target.value)}
                    placeholder="Type your guess…"
                    maxLength={80}
                    autoComplete="off"
                  />
                  <button
                    type="submit"
                    className="draw-primary"
                    disabled={guess.trim().length === 0}
                  >
                    Guess
                  </button>
                </form>
                <button
                  type="button"
                  className="draw-secondary"
                  onClick={startRound}
                  title="Start a new round and become the drawer"
                >
                  I'll draw
                </button>
              </div>
            )}
          </div>
        </div>

        <aside className="draw-sidebar">
          <div className="draw-panel">
            <h3 className="draw-panel-title">Players ({players.length})</h3>
            <ul className="draw-player-list">
              {sortedPlayers.map((player) => (
                <li key={player.clientId} className="draw-player">
                  <span className="draw-player-name">
                    {player.name}
                    {player.name === name ? <span className="draw-you">You</span> : null}
                  </span>
                  <span className="draw-player-score">{scores[player.name] ?? 0}</span>
                </li>
              ))}
              {sortedPlayers.length === 0 ? (
                <li className="draw-panel-empty">Waiting for players…</li>
              ) : null}
            </ul>
          </div>

          <div className="draw-panel">
            <h3 className="draw-panel-title">Guesses</h3>
            <ul className="draw-guess-list">
              {guesses.length === 0 ? (
                <li className="draw-panel-empty">No guesses yet.</li>
              ) : null}
              {[...guesses]
                .reverse()
                .slice(0, 40)
                .map((guess) => (
                  <li key={guess.id} className="draw-guess-item">
                    <span className="draw-guess-name">{guess.name}</span>
                    <span className="draw-guess-text">{guess.text}</span>
                  </li>
                ))}
            </ul>
          </div>

          {isDrawer && phase === 'drawing' ? (
            <button
              type="button"
              className="draw-danger draw-big"
              onClick={() => revealRound('giveUp')}
            >
              Give up / Reveal
            </button>
          ) : null}
        </aside>
      </div>
    </section>
  )
}