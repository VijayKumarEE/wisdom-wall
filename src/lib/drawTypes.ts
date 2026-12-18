export interface DrawPoint {
  x: number
  y: number
}

export interface DrawStroke {
  id: string
  color: string
  width: number
  points: DrawPoint[]
}

export type DrawTool = 'draw' | 'eraser'

export interface RoundPayload {
  drawer: string
  length: number
  roundId: string
  startTime: number
}

export interface SyncPayload {
  roundId: string | null
  length: number
  drawer: string | null
  startTime: number | null
  strokes: DrawStroke[]
}

export interface GuessPayload {
  name: string
  text: string
  id: string
  roundId: string
}

export interface CorrectPayload {
  name: string
  roundId: string
  word: string
}

export interface RevealPayload {
  word: string
  roundId: string
  reason: 'timeout' | 'giveUp'
}

export interface StrokePayload {
  id: string
  color: string
  width: number
  points: DrawPoint[]
}

export interface ClearPayload {
  roundId: string
}

export interface UndoPayload {
  id: string
  roundId: string
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

export function normalizeGuess(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}