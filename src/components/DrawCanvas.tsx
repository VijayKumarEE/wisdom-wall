import { useEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { newId, type DrawPoint, type DrawStroke, type DrawTool } from '../lib/drawTypes.ts'

interface DrawCanvasProps {
  strokes: DrawStroke[]
  interactive: boolean
  color: string
  width: number
  tool: DrawTool
  onBatch: (id: string, color: string, width: number, points: DrawPoint[]) => void
  onEnd: (id: string, color: string, width: number, points: DrawPoint[]) => void
}

interface ActiveStroke {
  id: string
  color: string
  width: number
  points: DrawPoint[]
  sent: number
  lastSent: number
}

export function DrawCanvas({
  strokes,
  interactive,
  color,
  width,
  tool,
  onBatch,
  onEnd,
}: DrawCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const strokesRef = useRef(strokes)
  const activeRef = useRef<ActiveStroke | null>(null)

  const getContext = () => canvasRef.current?.getContext('2d') ?? null

  const paintStroke = (
    context: CanvasRenderingContext2D,
    stroke: DrawStroke,
    cssWidth: number,
    cssHeight: number,
  ) => {
    if (stroke.points.length === 0) return
    const eraser = stroke.color === 'eraser'
    context.save()
    context.globalCompositeOperation = eraser ? 'destination-out' : 'source-over'
    context.strokeStyle = eraser ? '#000000' : stroke.color
    context.lineWidth = Math.max(1, stroke.width * (cssWidth / 1000))
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.beginPath()
    stroke.points.forEach((point, index) => {
      const x = point.x * cssWidth
      const y = point.y * cssHeight
      if (index === 0) context.moveTo(x, y)
      else context.lineTo(x, y)
    })
    if (stroke.points.length === 1) {
      const point = stroke.points[0]
      context.lineTo(point.x * cssWidth + 0.01, point.y * cssHeight)
    }
    context.stroke()
    context.restore()
  }

  const redraw = () => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const rect = wrap.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return
    const context = getContext()
    if (!context) return
    const dpr = canvas.width / rect.width || 1
    context.setTransform(dpr, 0, 0, dpr, 0, 0)
    context.clearRect(0, 0, rect.width, rect.height)
    for (const stroke of strokesRef.current) {
      paintStroke(context, stroke, rect.width, rect.height)
    }
    if (activeRef.current) paintStroke(context, activeRef.current, rect.width, rect.height)
  }

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return

    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const pixelWidth = Math.max(1, Math.round(rect.width * dpr))
      const pixelHeight = Math.max(1, Math.round(rect.height * dpr))
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth
        canvas.height = pixelHeight
      }
      redraw()
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(wrap)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    strokesRef.current = strokes
    redraw()
  }, [strokes])

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>): DrawPoint => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0.5, y: 0.5 }
    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return { x: 0.5, y: 0.5 }
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    }
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!interactive) return
    event.preventDefault()
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.setPointerCapture(event.pointerId)
    const point = pointFromEvent(event)
    activeRef.current = {
      id: newId(),
      color: tool === 'eraser' ? 'eraser' : color,
      width,
      points: [point],
      sent: 0,
      lastSent: performance.now(),
    }
    const context = getContext()
    const rect = canvas.getBoundingClientRect()
    if (context) paintStroke(context, activeRef.current, rect.width, rect.height)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const active = activeRef.current
    if (!active) return
    event.preventDefault()
    const point = pointFromEvent(event)
    const last = active.points[active.points.length - 1]
    active.points.push(point)

    const canvas = canvasRef.current
    const context = getContext()
    const rect = canvas?.getBoundingClientRect()
    if (context && rect) {
      context.save()
      context.globalCompositeOperation = active.color === 'eraser' ? 'destination-out' : 'source-over'
      context.strokeStyle = active.color === 'eraser' ? '#000000' : active.color
      context.lineWidth = Math.max(1, active.width * (rect.width / 1000))
      context.lineCap = 'round'
      context.lineJoin = 'round'
      context.beginPath()
      context.moveTo(last.x * rect.width, last.y * rect.height)
      context.lineTo(point.x * rect.width, point.y * rect.height)
      context.stroke()
      context.restore()
    }

    const now = performance.now()
    if (now - active.lastSent >= 50) {
      const batch = active.points.slice(active.sent)
      active.sent = active.points.length
      active.lastSent = now
      if (batch.length > 0) onBatch(active.id, active.color, active.width, batch)
    }
  }

  const finishStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const active = activeRef.current
    if (!active) return
    activeRef.current = null
    const canvas = canvasRef.current
    if (canvas?.hasPointerCapture(event.pointerId)) {
      canvas.releasePointerCapture(event.pointerId)
    }
    const remaining = active.points.slice(active.sent)
    if (remaining.length > 0) onBatch(active.id, active.color, active.width, remaining)
    onEnd(active.id, active.color, active.width, active.points.slice())
  }

  return (
    <div className="draw-canvas-stage" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className={`draw-canvas ${interactive ? 'is-drawable' : ''}`}
        style={{ touchAction: 'none' }}
        role="img"
        aria-label={interactive ? 'Drawing canvas' : 'Live drawing'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
      />
    </div>
  )
}