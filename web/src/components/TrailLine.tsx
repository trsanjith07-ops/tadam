import { useEffect, useRef, useState } from 'react'

type P = { x: number; y: number }

/** Straight runs with rounded corners through the points. */
function rounded(points: P[], radius: number) {
  let d = ''
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!, c = points[i + 1]
    if (!c) { d += `L${b.x} ${b.y}`; break }
    const la = Math.hypot(b.x - a.x, b.y - a.y), lb = Math.hypot(c.x - b.x, c.y - b.y)
    const r = Math.min(radius, la / 2, lb / 2)
    if (!r) continue
    d += `L${b.x + ((a.x - b.x) / la) * r} ${b.y + ((a.y - b.y) / la) * r}Q${b.x} ${b.y} ${b.x + ((c.x - b.x) / lb) * r} ${b.y + ((c.y - b.y) / lb) * r}`
  }
  return d
}

/** How far along the way (0 to 1) the line first reaches this height. Corners are small, so straight runs are close enough. */
function shareAt(points: P[], y: number) {
  const runs = points.slice(1).map((b, i) => Math.hypot(b.x - points[i]!.x, b.y - points[i]!.y))
  const total = runs.reduce((a, b) => a + b, 0)
  let done = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!, run = runs[i - 1]!
    if (b.y > y) return (done + (run * Math.max(0, y - a.y)) / (b.y - a.y)) / total
    done += run
  }
  return 1
}

/**
 * The trail on Home. It starts under the tracking box, bends around the sections, passes the five moments and ends at the footer.
 * It reads the real positions of the elements marked with data-trail, so it always fits the content.
 */
export function TrailLine() {
  const svg = useRef<SVGSVGElement>(null)
  const path = useRef<SVGPathElement>(null)
  const [shape, setShape] = useState({ d: '', points: [] as P[], w: 0, h: 0, end: { x: 0, y: 0 }, thick: 4 })
  const drawn = useRef(0) // the share that is on the screen now
  const dot = useRef<SVGCircleElement>(null)

  useEffect(() => {
    const root = svg.current!.parentElement!
    const measure = () => {
      const base = root.getBoundingClientRect()
      const box = (name: string) => { const r = root.querySelector(`[data-trail="${name}"]`)!.getBoundingClientRect(); return { left: r.left - base.left, right: r.right - base.left, top: r.top - base.top, bottom: r.bottom - base.top } }
      const w = base.width, h = root.offsetHeight
      const start = box('start'), today = box('today'), map = box('map')
      const spots = [...root.querySelectorAll('[data-trail-spot]')].map((e) => { const r = e.getBoundingClientRect(); return { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2 } })
      const wide = w >= 1024
      const side = wide ? Math.min(56, start.left / 2) : 0
      const left = wide ? start.left - side : 7, right = wide ? w - start.left + side : w - 7
      const first = spots[0]!, last = spots.at(-1)!
      const x0 = start.left + (wide ? 72 : 32)
      let points: P[]
      const lane = start.bottom + (wide ? 48 : 28)
      if (wide) {
        // It changes height only in the gaps between the five columns, so it never runs through text or drawings.
        const steps = spots.slice(1).flatMap((s, i) => [{ x: s.x - 32, y: spots[i]!.y }, { x: s.x - 32, y: s.y }])
        points = [{ x: x0, y: start.bottom }, { x: x0, y: lane }, { x: left, y: lane }, { x: left, y: first.y }, ...steps, { x: right, y: last.y }, { x: right, y: map.top }, { x: left, y: map.top }, { x: left, y: h - 56 }, { x: x0, y: h - 56 }, { x: x0, y: h - 8 }]
      } else {
        points = [{ x: x0, y: start.bottom }, { x: x0, y: lane }, { x: left, y: lane }, { x: left, y: first.y - 40 }, { x: first.x, y: first.y - 40 }, last, { x: last.x, y: today.top }, { x: right, y: today.top }, { x: right, y: map.top }, { x: left, y: map.top }, { x: left, y: h - 28 }, { x: x0, y: h - 28 }, { x: x0, y: h - 7 }]
      }
      setShape({ d: `M${x0} ${start.bottom}` + rounded(points, wide ? 32 : 18), points, w, h, end: { x: x0, y: h - (wide ? 8 : 7) }, thick: wide ? 4 : 3 })
    }
    const watch = new ResizeObserver(measure)
    watch.observe(root) // it also reports the first size
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    if (!shape.d) return
    const p = path.current!, total = p.getTotalLength()
    p.style.strokeDasharray = `${total} ${total}`
    const show = (share: number) => { p.style.strokeDashoffset = String(Math.max(0, total * (1 - share))); dot.current!.style.opacity = share > 0.997 ? '1' : '0' }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { show(1); return }
    let frame = 0, last = 0, target = 0
    // It follows the reader with a short delay and never swings back over the place.
    const move = (now: number) => {
      drawn.current += (target - drawn.current) * (1 - Math.exp(-(last ? now - last : 16) / 160))
      last = now
      if (Math.abs(target - drawn.current) < 0.0005) drawn.current = target
      show(drawn.current)
      frame = drawn.current === target ? 0 : requestAnimationFrame(move)
    }
    const follow = () => {
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4
      target = atEnd ? 1 : shareAt(shape.points, innerHeight * 0.72 - svg.current!.getBoundingClientRect().top)
      if (!frame) { last = 0; frame = requestAnimationFrame(move) }
    }
    show(drawn.current); follow()
    addEventListener('scroll', follow, { passive: true })
    return () => { cancelAnimationFrame(frame); removeEventListener('scroll', follow) }
  }, [shape])

  return (
    <svg ref={svg} aria-hidden="true" width={shape.w} height={shape.h} className="pointer-events-none absolute top-0 left-0 z-10">
      <path ref={path} d={shape.d} fill="none" stroke="var(--color-trail)" strokeWidth={shape.thick} strokeLinecap="round" />
      <circle ref={dot} cx={shape.end.x} cy={shape.end.y} r={shape.thick * 2.2} fill="var(--color-trail)" opacity={0} />
    </svg>
  )
}
