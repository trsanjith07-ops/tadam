import type { Station } from '../lib/types'

/** Cities as dots, joined to their sort centre. No country outline and no borders, on purpose. */
export function NetworkMap({ stations, active, className }: { stations: Station[]; active?: string; className?: string }) {
  const sorts = stations.filter((s) => s.kind === 'sort_centre')
  const cities = [...new Set(stations.map((s) => s.city))].map((city) => {
    const here = stations.filter((s) => s.city === city)
    const avg = (f: (s: Station) => number) => here.reduce((n, s) => n + f(s), 0) / here.length
    return { city, x: avg((s) => s.map_x), y: avg((s) => s.map_y), n: here.filter((s) => s.kind === 'station').length, sort: here.find((s) => s.kind === 'sort_centre'), region: here[0]!.region }
  })
  const hubFor = (region: string) => cities.find((c) => c.sort && (region === 'South' ? c.region === 'South' : c.region !== 'South'))
  // Names stand on the side away from the sort centre, unless another city is already there.
  const labelLeft = (c: (typeof cities)[number]) => !c.sort && (hubFor(c.region)?.x ?? 0) > c.x && !cities.some((o) => o.x < c.x && c.x - o.x < 150 && Math.abs(o.y - c.y) < 30)
  const hubs = cities.filter((c) => c.sort)
  return (
    <svg viewBox="40 90 690 980" className={className} role="img" aria-label={`Map of the network: ${cities.map((c) => c.city).join(', ')}. ${sorts.length} sort centres connect them.`}>
      <g stroke="#8FB0A6" strokeWidth="2" fill="none">
        {hubs.length === 2 && <path d={`M${hubs[0]!.x} ${hubs[0]!.y}L${hubs[1]!.x} ${hubs[1]!.y}`} strokeWidth="5" />}
        {cities.filter((c) => !c.sort).map((c) => { const h = hubFor(c.region); return h && <path key={c.city} d={`M${c.x} ${c.y}L${h.x} ${h.y}`} /> })}
      </g>
      {cities.map((c) => (
        <g key={c.city}>
          {c.sort ? <><circle cx={c.x} cy={c.y} r="17" fill="#F3F6F4" stroke="#0B3B34" strokeWidth="4" /><circle cx={c.x} cy={c.y} r="8" fill="#0B3B34" /></> : <circle cx={c.x} cy={c.y} r="9" fill="#0B3B34" />}
          {active === c.city && <circle cx={c.x} cy={c.y} r="24" fill="none" stroke="#0B3B34" strokeWidth="3" />}
          <text x={c.x + (labelLeft(c) ? -1 : 1) * (c.sort ? 28 : 20)} y={c.y + 9} textAnchor={labelLeft(c) ? 'end' : 'start'} fontSize="27" fontWeight={active === c.city ? 700 : 500} fill="#14211E" stroke="#F3F6F4" strokeWidth="9" strokeLinejoin="round" paintOrder="stroke">{c.city}</text>
        </g>
      ))}
    </svg>
  )
}
