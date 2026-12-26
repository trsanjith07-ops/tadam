import { useMotionValue, useReducedMotion, useSpring } from 'motion/react'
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

/**
 * The trail on Home. It starts under the tracking box, bends around the sections, passes the five moments and ends at the footer.
 * It reads the real positions of the elements marked with data-trail, so it always fits the content.
 */
export function TrailLine() {
  const svg = useRef<SVGSVGElement>(null)
  const path = useRef<SVGPathElement>(null)
  const [shape, setShape] = useState({ d: '', w: 0, h: 0, end: { x: 0, y: 0 }, thick: 4 })
  const still = useReducedMotion()
  const target = useMotionValue(0)
  const drawn = useSpring(target, { stiffness: 60, damping: 20, restDelta: 0.5 }) // damped, so it never swings back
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
      let d = `M${x0} ${start.bottom}`
      const lane = start.bottom + (wide ? 48 : 28)
      if (wide) {
        // It changes height only in the gaps between the five columns, so it never runs through text or drawings.
        const steps = spots.slice(1).flatMap((s, i) => [{ x: s.x - 32, y: spots[i]!.y }, { x: s.x - 32, y: s.y }])
        d += rounded([{ x: x0, y: start.bottom }, { x: x0, y: lane }, { x: left, y: lane }, { x: left, y: first.y }, ...steps, { x: right, y: last.y }, { x: right, y: map.top }, { x: left, y: map.top }, { x: left, y: h - 56 }, { x: x0, y: h - 56 }, { x: x0, y: h - 8 }], 32)
      } else {
        d += rounded([{ x: x0, y: start.bottom }, { x: x0, y: lane }, { x: left, y: lane }, { x: left, y: first.y - 40 }, { x: first.x, y: first.y - 40 }, last, { x: last.x, y: today.top }, { x: right, y: today.top }, { x: right, y: map.top }, { x: left, y: map.top }, { x: left, y: h - 28 }, { x: x0, y: h - 28 }, { x: x0, y: h - 7 }], 18)
      }
      setShape({ d, w, h, end: { x: x0, y: h - (wide ? 8 : 7) }, thick: wide ? 4 : 3 })
    }
    const watch = new ResizeObserver(measure)
    watch.observe(root)
    measure()
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    if (!shape.d) return
    const p = path.current!, total = p.getTotalLength()
    p.style.strokeDasharray = `${total} ${total}`
    // For each step along the line: the lowest point reached so far. The line is drawn to where the reader is.
    const steps = 500, reach: number[] = []
    for (let i = 0, low = 0; i <= steps; i++) { low = Math.max(low, p.getPointAtLength((total * i) / steps).y); reach.push(low) }
    const show = (len: number) => { p.style.strokeDashoffset = String(Math.max(0, total - len)); dot.current!.style.opacity = len > total - 12 ? '1' : '0' }
    const follow = () => {
      const top = svg.current!.getBoundingClientRect().top
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4
      const y = innerHeight * 0.72 - top
      let i = reach.findIndex((v) => v > y)
      if (i < 0 || atEnd) i = steps
      target.set((total * i) / steps)
    }
    if (still) { show(total); return }
    const stop = drawn.on('change', show)
    show(drawn.get()); follow()
    addEventListener('scroll', follow, { passive: true })
    return () => { stop(); removeEventListener('scroll', follow) }
  }, [shape, still, drawn, target])

  return (
    <svg ref={svg} aria-hidden="true" width={shape.w} height={shape.h} className="pointer-events-none absolute top-0 left-0 z-10">
      <path ref={path} d={shape.d} fill="none" stroke="var(--color-trail)" strokeWidth={shape.thick} strokeLinecap="round" />
      <circle ref={dot} cx={shape.end.x} cy={shape.end.y} r={shape.thick * 2.2} fill="var(--color-trail)" opacity={0} />
    </svg>
  )
}
