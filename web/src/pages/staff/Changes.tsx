import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Field } from '../../components/ui'
import { count, dayAndTime } from '../../lib/format'
import { useStaff, type Change, type Paged } from '../../lib/staff'
import { Box, Head, Pages, Scroll, Wait } from './parts'

const areas: Record<string, string> = { station: 'Station', service: 'Service', setting: 'Setting', pipeline: 'Pipeline', user: 'User' }
const target = (c: Change) => (c.area === 'pipeline' ? <Link className="link" to={`/staff/pipeline/steps/${c.target}`}>{c.target}</Link> : c.area === 'station' ? <Link className="link" to={`/staff/stations/${c.target}`}>{c.target}</Link> : c.target)

export function Changes() {
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState(params.get('q') ?? '')
  const q = useStaff<Paged<Change> & { people: string[] }>(`/changes?${params}`)
  const set = (k: string, v: string) => { const p = new URLSearchParams(params); p.delete('page'); if (v) p.set(k, v); else p.delete(k); setParams(p) }
  const pick = (k: string, label: string, options: [string, string][]) => <Field label={label}>{(p) => <select {...p} className="field" value={params.get(k) ?? ''} onChange={(e) => set(k, e.target.value)}><option value="">All</option>{options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>}</Field>
  return (
    <>
      <Head title="Changes" note="Who changed what, and when. Nothing here can be edited or deleted." />
      <Box><div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {pick('area', 'Area', Object.entries(areas))}{pick('by', 'By', (q.data?.people ?? []).map((x) => [x, x]))}
        <Field label="From">{(p) => <input {...p} type="date" className="field" value={params.get('date_from') ?? ''} onChange={(e) => set('date_from', e.target.value)} />}</Field>
        <Field label="To">{(p) => <input {...p} type="date" className="field" value={params.get('date_to') ?? ''} onChange={(e) => set('date_to', e.target.value)} />}</Field>
        <form className="col-span-2 lg:col-span-1" role="search" onSubmit={(e) => { e.preventDefault(); set('q', text.trim()) }}><Field label="Words">{(p) => <input {...p} type="search" className="field" value={text} onChange={(e) => { setText(e.target.value); if (!e.target.value) set('q', '') }} placeholder="Then press Enter" />}</Field></form>
      </div></Box>
      <Box className="mt-5"><Wait q={q}>{(d) => <><p className="mb-3 text-muted" aria-live="polite">{count(d.total)} {d.total === 1 ? 'change' : 'changes'}</p>
        {d.total === 0 ? <div><p>No change fits these filters.</p><button type="button" className="btn-quiet mt-4" onClick={() => { setText(''); setParams({}) }}>Clear the filters</button></div> : <Scroll label="Changes"><table className="tbl"><thead><tr><th>When</th><th>What</th><th>Before</th><th>After</th><th>By</th><th>Area</th><th>Item</th><th>Number</th></tr></thead><tbody>{d.rows.map((c) => <tr key={c.id}><td className="whitespace-nowrap">{dayAndTime(c.changed_at)}</td><td className="long min-w-56 font-medium">{c.summary}</td><td className="long">{c.before}</td><td className="long">{c.after}</td><td className="whitespace-nowrap">{c.changed_by}</td><td>{areas[c.area]}</td><td>{target(c)}</td><td className="font-mono text-sm whitespace-nowrap">{c.id}</td></tr>)}</tbody></table></Scroll>}
        <Pages page={d.page} pages={d.pages} go={(n) => { const p = new URLSearchParams(params); p.set('page', String(n)); setParams(p) }} /></>}</Wait></Box>
    </>
  )
}
