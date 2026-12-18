import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase.ts'
import { newId } from '../lib/drawTypes.ts'
import { getProfile } from '../lib/identity.ts'
import { TEAM } from '../team.ts'
import { HOTSEAT_PROMPTS } from '../hotseatPrompts.ts'

const ROOM_CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const DURATION_SECONDS = 60
const SPIN_MS = 3000

function createRoomCode(): string {
  const values = new Uint32Array(4)
  crypto.getRandomValues(values)
  return Array.from(values, (value) => ROOM_CODE_CHARS[value % ROOM_CODE_CHARS.length]).join('')
}

function pickPrompt(about: string): string {
  const template = HOTSEAT_PROMPTS[Math.floor(Math.random() * HOTSEAT_PROMPTS.length)]
  return template.text.replace('{about}', about)
}

function formatCountdown(milliseconds: number): string {
  const totalSeconds = Math.ceil(Math.max(0, milliseconds) / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

interface PresenceMember {
  clientId: string
  name: string
}

interface SpinPayload {
  roundId: string
  speaker: string
  about: string
  promptText: string
  startedAt: number
  durationSeconds: number
}

type Phase = 'idle' | 'spinning' | 'round'

interface HotSeatProps {
  room: string | null
  name: string
}

export default function HotSeat({ room: initialRoom, name }: HotSeatProps) {
  const profile = getProfile() ?? name
  const [clientId] = useState(() => crypto.randomUUID())
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const [connected, setConnected] = useState(false)
  const [players, setPlayers] = useState<PresenceMember[]>([])
  const [lobbyError, setLobbyError] = useState<string | null>(null)
  const [joinCode, setJoinCode] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [round, setRound] = useState<SpinPayload | null>(null)
  const [seenSpeakers, setSeenSpeakers] = useState<Set<string>>(new Set())
  const [thanksCount, setThanksCount] = useState(0)
  const [thanksHearts, setThanksHearts] = useState<{ id: string; x: number; y: number }[]>([])
  const [passMessage, setPassMessage] = useState<string | null>(null)
  const [presenter, setPresenter] = useState(false)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const [highlighted, setHighlighted] = useState<string | null>(null)
  const [landed, setLanded] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const roundRef = useRef<SpinPayload | null>(null)
  const seenRef = useRef<Set<string>>(new Set())
  const poolRef = useRef<string[]>([])
  useEffect(() => {
    roundRef.current = round
    seenRef.current = seenSpeakers
  }, [round, seenSpeakers])

  const presentNames = players.map((p) => p.name)
  const teamPresent = presentNames.filter((n) => TEAM.includes(n))
  const usablePool = useMemo(
    () => (teamPresent.length >= 3 ? teamPresent : [...TEAM]),
    [teamPresent],
  )

  useEffect(() => {
    poolRef.current = usablePool
  }, [usablePool])

  useEffect(() => {
    if (!initialRoom) return
    const channel = supabase.channel(`hotseat-${initialRoom}`, {
      config: { broadcast: { self: true } },
    })
    channelRef.current = channel

    channel
      .on('broadcast', { event: 'spin' }, (payload) => {
        const incoming = payload.payload as SpinPayload
        if (roundRef.current && incoming.roundId === roundRef.current.roundId) {
          return
        }
        setRound(incoming)
        setPhase('round')
        setLanded(null)
        setHighlighted(null)
        setSeenSpeakers((prev) => {
          const next = new Set(prev)
          next.add(incoming.speaker)
          if (next.size >= poolRef.current.length) {
            return new Set()
          }
          return next
        })
      })
      .on('broadcast', { event: 'pass' }, () => {
        setPassMessage("No problem, let's try another")
        setTimeout(() => setPassMessage(null), 2500)
      })
      .on('broadcast', { event: 'thanks' }, () => {
        setThanksCount((prev) => prev + 1)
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

    channel.subscribe((status) => {
      setConnected(status === 'SUBSCRIBED')
      if (status === 'SUBSCRIBED') {
        void channel.track({ clientId, name: profile })
      }
    })

    return () => {
      channelRef.current = null
      void channel.unsubscribe()
    }
  }, [initialRoom, clientId, profile])

  useEffect(() => {
    if (phase !== 'round' || !round) return
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [phase, round])

  const remainingMs = round ? Math.max(0, round.startedAt + round.durationSeconds * 1000 - now) : 0
  const timeUp = remainingMs <= 0
  const isSpeaker = round ? round.speaker === profile : false

  useEffect(() => {
    if (phase !== 'spinning' || !round) return
    const pool = poolRef.current
    const iv = window.setInterval(() => {
      const current = pool[Math.floor(Math.random() * pool.length)]
      setHighlighted(current)
    }, 60)
    const t1 = window.setTimeout(() => {
      setHighlighted(round.speaker)
      setLanded(round.speaker)
    }, 900)
    const t2 = window.setTimeout(() => {
      setHighlighted(round.about)
      setLanded(round.about)
    }, 1900)
    const t3 = window.setTimeout(() => {
      setPhase('round')
    }, SPIN_MS)
    return () => {
      window.clearInterval(iv)
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.clearTimeout(t3)
    }
  }, [phase, round])

  const handleSpin = useCallback(() => {
    if (usablePool.length < 2) {
      setLobbyError('Need at least two people in the room to spin.')
      return
    }
    setLobbyError(null)
    const unseen = usablePool.filter((n) => !seenRef.current.has(n))
    const candidates = unseen.length > 0 ? unseen : usablePool
    const speaker = candidates[Math.floor(Math.random() * candidates.length)]
    const others = usablePool.filter((n) => n !== speaker)
    const about = others[Math.floor(Math.random() * others.length)]
    const startedAt = Date.now()
    const payload: SpinPayload = {
      roundId: newId(),
      speaker,
      about,
      promptText: pickPrompt(about),
      startedAt,
      durationSeconds: DURATION_SECONDS,
    }
    setRound(payload)
    const pool = usablePool
    setHighlighted(pool[Math.floor(Math.random() * pool.length)])
    setPhase('spinning')
    setLanded(null)
    setSeenSpeakers((prev) => {
      const next = new Set(prev)
      next.add(speaker)
      if (next.size >= usablePool.length) {
        return new Set()
      }
      return next
    })
    channelRef.current?.send({
      type: 'broadcast',
      event: 'spin',
      payload,
    })
  }, [usablePool])

  const handlePass = useCallback(() => {
    if (!round || !isSpeaker) return
    setPassMessage("No problem, let's try another")
    setTimeout(() => setPassMessage(null), 2500)
    channelRef.current?.send({
      type: 'broadcast',
      event: 'pass',
      payload: { roundId: round.roundId },
    })
    handleSpin()
  }, [round, isSpeaker, handleSpin])

  const handleThanks = useCallback(() => {
    if (!round) return
    channelRef.current?.send({
      type: 'broadcast',
      event: 'thanks',
      payload: { roundId: round.roundId },
    })
    const id = crypto.randomUUID()
    const heart = { id, x: 10 + Math.random() * 80, y: 10 + Math.random() * 60 }
    setThanksHearts((prev) => [...prev, heart])
    setTimeout(() => {
      setThanksHearts((prev) => prev.filter((h) => h.id !== id))
    }, 900)
  }, [round])

  const handleCopyInvite = async () => {
    const link = `${window.location.href.split('#')[0]}#/hotseat/${initialRoom}`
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
    setTimeout(() => setCopyState('idle'), 2500)
  }

  const handleCreate = () => {
    window.location.hash = `#/hotseat/${createRoomCode()}`
  }

  const handleJoin = (event: React.FormEvent) => {
    event.preventDefault()
    const code = joinCode.trim().toUpperCase()
    if (!/^[A-Z]{4}$/.test(code)) {
      setLobbyError('Enter a 4-letter room code, like ABCD.')
      return
    }
    setLobbyError(null)
    window.location.hash = `#/hotseat/${code}`
  }

  const sortedPlayers = [...players].sort((a, b) => a.name.localeCompare(b.name))
  const nextLabel = phase === 'idle' ? 'Spin' : 'Next turn'

  return (
    <section className={`hotseat ${presenter ? 'hotseat-presenter' : ''}`}>
      {initialRoom ? (
        <>
          <header className="hotseat-room-header">
            <div className="hotseat-room-heading">
              <h2 className="hotseat-room-title">Hot Seat</h2>
              <span className="hotseat-code">{initialRoom}</span>
              <button type="button" className="draw-secondary" onClick={handleCopyInvite}>
                {copyState === 'copied' ? 'Invite copied!' : copyState === 'error' ? 'Copy failed' : 'Copy invite link'}
              </button>
              <span className={`hotseat-connection ${connected ? 'is-connected' : ''}`}>
                <span className="hotseat-connection-dot" aria-hidden="true" />
                {connected ? 'Connected' : 'Connecting…'}
              </span>
            </div>
            <a className="draw-leave" href="#/hotseat">
              Leave room
            </a>
          </header>

          {!presenter && (
            <div className="hotseat-presence">
              <span className="hotseat-presence-title">Present ({players.length})</span>
              <ul className="hotseat-presence-list">
                {sortedPlayers.map((player) => (
                  <li key={player.clientId} className="hotseat-presence-item">
                    {player.name}
                    {player.name === profile ? <span className="hotseat-you">You</span> : null}
                  </li>
                ))}
                {sortedPlayers.length === 0 && (
                  <li className="hotseat-panel-empty">Waiting for players…</li>
                )}
              </ul>
            </div>
          )}

          <p className="hotseat-rules">Speak it out loud on the call. Be kind and specific. Pass anytime.</p>

          {phase === 'idle' && (
            <div className="hotseat-idle">
              <p className="hotseat-idle-text">Press {nextLabel} to pick a speaker and a topic.</p>
            </div>
          )}

          {phase === 'spinning' && (
            <div className="hotseat-spin">
              <div className="hotseat-spin-stage">
                <span className="hotseat-spin-pointer" aria-hidden="true">
                  ▼
                </span>
                <div className="hotseat-spin-ring">
                  {usablePool.map((n) => (
                    <div
                      key={n}
                      className={`hotseat-spin-name ${
                        highlighted === n ? 'is-hit' : ''
                      } ${landed === n ? 'is-landed' : ''}`}
                    >
                      {n}
                    </div>
                  ))}
                </div>
              </div>
              {landed && <div className="hotseat-landed">{landed}</div>}
            </div>
          )}

          {phase === 'round' && round && !presenter && (
            <div className="hotseat-round">
              <div className="hotseat-round-head">
                <div>
                  <span className="hotseat-role">Speaking</span>
                  <span className="hotseat-name is-speaker">{round.speaker}</span>
                </div>
                <div>
                  <span className="hotseat-role">About</span>
                  <span className="hotseat-name">{round.about}</span>
                </div>
              </div>
              <div className="hotseat-prompt">{round.promptText}</div>
              <div className="hotseat-timer">
                {formatCountdown(remainingMs)}{timeUp ? ' — Time is up' : ''}
              </div>
              <div className="hotseat-hearts" aria-label="Thanks hearts">
                {thanksHearts.map((h) => (
                  <span
                    key={h.id}
                    className="floating-heart"
                    style={{ left: `${h.x}%`, top: `${h.y}%` }}
                    aria-hidden="true"
                  >
                    ❤️
                  </span>
                ))}
              </div>
              <div className="hotseat-controls">
                <button type="button" className="draw-primary draw-big" onClick={handleSpin}>
                  {nextLabel}
                </button>
                {isSpeaker && !presenter && (
                  <button type="button" className="draw-secondary" onClick={handlePass}>
                    Pass
                  </button>
                )}
                {!presenter && (
                  <button type="button" className="draw-secondary" onClick={handleThanks}>
                    Thank you <span aria-hidden="true">❤️</span>
                  </button>
                )}
              </div>
              <div className="hotseat-thanks">
                Thanks <span aria-hidden="true">❤️</span> {thanksCount}
              </div>
              {passMessage && <p className="hotseat-pass-msg">{passMessage}</p>}
            </div>
          )}

          {!presenter && (
            <div className="hotseat-presenter-bar">
              <button
                type="button"
                className="presenter-toggle"
                onClick={() => setPresenter(true)}
                aria-pressed={false}
              >
                Presenter mode
              </button>
            </div>
          )}

          {presenter && (
            <div className="hotseat-presenter-panel">
              <h2 className="hotseat-presenter-title">
                {round ? round.promptText : 'Hot Seat — Presenter mode'}
              </h2>
              {round && (
                <>
                  <div className="hotseat-presenter-name">{round.speaker}</div>
                  <div className="hotseat-presenter-timer">{formatCountdown(remainingMs)}</div>
                </>
              )}
              <div className="hotseat-presenter-controls">
                <button type="button" className="draw-primary draw-big" onClick={handleSpin}>
                  {nextLabel}
                </button>
                <button type="button" className="presenter-exit" onClick={() => setPresenter(false)}>
                  Exit
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="draw-lobby-card">
          <p className="draw-eyebrow">Hot Seat</p>
          <h2>Hot Seat</h2>
          <p className="draw-lobby-text">
            Spin the wheel to pick a speaker and a topic to talk about on the call. No sign-up needed — just share a room code.
          </p>
          <button type="button" className="draw-primary draw-big" onClick={handleCreate}>
            Create room
          </button>
          <div className="draw-join">
            <h3 className="draw-join-title">Or join a room</h3>
            <form className="draw-join-form" onSubmit={handleJoin}>
              <label htmlFor="hotseat-join-room" className="visually-hidden">
                Room code
              </label>
              <input
                id="hotseat-join-room"
                className="draw-join-input"
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                placeholder="ABCD"
                maxLength={4}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={lobbyError ? true : undefined}
              />
              <button type="submit" className="draw-secondary">
                Join room
              </button>
            </form>
            {lobbyError ? <p className="draw-error">{lobbyError}</p> : null}
          </div>
          <p className="draw-lobby-hint">
            Codes are four letters. Open the link in a second window or on another device to play together.
          </p>
        </div>
      )}
    </section>
  )
}
