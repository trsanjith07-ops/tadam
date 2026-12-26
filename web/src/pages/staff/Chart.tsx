import { useReducedMotion } from 'motion/react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { count, shortDate } from '../../lib/format'
import { percent, type Day } from '../../lib/staff'
import { Scroll } from './parts'

function Tip({ active, payload }: { active?: boolean; payload?: readonly { payload?: Day }[] }) {
  const d = payload?.[0]?.payload
  if (!active || !d) return null
  return <div className="rounded-field border border-line bg-white px-3 py-2 text-sm leading-snug"><p className="font-medium">{shortDate(d.day)}</p><p className="text-lg">{percent(d.on_time_pct)} on time</p><p className="text-muted">{count(d.late)} of {count(d.parcels)} late</p></div>
}

/** Eight weeks of the on-time percentage. The trail is the only line, and its dot is the last day. */
export function OnTimeChart({ days }: { days: Day[] }) {
  const still = useReducedMotion()
  const low = Math.min(90, Math.floor(Math.min(...days.map((d) => d.on_time_pct)) / 5) * 5)
  const ticks = Array.from({ length: (100 - low) / 5 + 1 }, (_, i) => low + i * 5)
  const weeks = days.filter((_, i) => (days.length - 1 - i) % 7 === 0).map((d) => d.day)
  return (
    <>
      <div className="h-[280px] overflow-hidden text-sm" role="img" aria-label={`Line chart: on-time percentage for ${days.length} days, from ${percent(days[0]!.on_time_pct)} to ${percent(days.at(-1)!.on_time_pct)}. The table below has every value.`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={days} margin={{ top: 12, right: 28, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="#D5DEDA" />
            <XAxis dataKey="day" ticks={weeks} tickFormatter={(d: string) => shortDate(d).replace(/^\w+ /, '')} tickLine={false} axisLine={{ stroke: '#D5DEDA' }} tick={{ fill: '#52625D', fontSize: 14 }} minTickGap={12} />
            <YAxis domain={[low, 100]} ticks={ticks} tickFormatter={(n: number) => `${n}%`} width={48} tickLine={false} axisLine={false} tick={{ fill: '#52625D', fontSize: 14 }} />
            <Tooltip content={<Tip />} cursor={{ stroke: '#52625D' }} isAnimationActive={false} />
            <Line type="linear" dataKey="on_time_pct" stroke="#C81E63" strokeWidth={2.5} strokeLinejoin="round" isAnimationActive={!still} animationDuration={900} activeDot={{ r: 5, fill: '#C81E63', stroke: '#fff', strokeWidth: 2 }}
              dot={({ index, cx, cy }: { index?: number; cx?: number; cy?: number }) => (index === days.length - 1 ? <circle key="last" cx={cx} cy={cy} r={6} fill="#C81E63" stroke="#fff" strokeWidth={2} /> : <g key={index} />)} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {low > 0 && <p className="mt-1 text-sm text-muted">The scale starts at {low}%.</p>}
      <details className="mt-3"><summary className="link inline-block">Show the numbers as a table</summary>
        <div className="mt-3 max-h-80 overflow-y-auto"><Scroll label="On-time percentage by day"><table className="tbl"><thead><tr><th>Day</th><th className="num">Parcels</th><th className="num">Late</th><th className="num">On time</th><th className="num">First published</th></tr></thead>
          <tbody>{[...days].reverse().map((d) => <tr key={d.day}><td>{shortDate(d.day)}</td><td className="num">{count(d.parcels)}</td><td className="num">{count(d.late)}</td><td className="num">{percent(d.on_time_pct)}</td><td className="num">{d.first_published == null ? '' : percent(d.first_published)}</td></tr>)}</tbody></table></Scroll></div></details>
    </>
  )
}
