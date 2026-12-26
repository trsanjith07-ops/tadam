import { Download } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { Field } from '../../components/ui'
import { count, shortDate } from '../../lib/format'
import { useStaff, type Paged, type ParcelRow, type StationRow } from '../../lib/staff'
import { Box, Head, Pages, Scroll, Tag, Wait } from './parts'

const services: Record<string, string> = { SUNRISE: 'Sunrise', DAY: 'Day', SAVER: 'Saver' }
const keys = ['date_from', 'date_to', 'station', 'service', 'status', 'late'] as const

export function Parcels() {
  const [params, setParams] = useSearchParams()
  // A phone number may be searched. So the search text is kept in the history entry and never in the address.
  const q = (useLocation().state as { q?: string } | null)?.q ?? ''
  const [text, setText] = useState(q)
  const page = Number(params.get('page') ?? 1)
  const wanted = new URLSearchParams()
  for (const k of keys) if (params.get(k)) wanted.set(k, params.get(k)!)
  if (q) wanted.set('q', q)
  const list = useStaff<Paged<ParcelRow>>(`/parcels?${wanted}${wanted.size ? '&' : ''}page=${page}`)
  const stations = useStaff<StationRow[]>('/stations')
  const change = (k: string, v: string, search = q) => { const p = new URLSearchParams(params); p.delete('page'); if (v) p.set(k, v); else p.delete(k); setParams(p, { state: { q: search } }) }
  const submit = (e: FormEvent) => { e.preventDefault(); change('page', '', text.trim()) }
  const pick = (k: string, label: string, options: [string, string][]) => <Field label={label}>{(p) => <select {...p} value={params.get(k) ?? ''} onChange={(e) => change(k, e.target.value)} className="field"><option value="">All</option>{options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>}</Field>
  return (
    <>
      <Head title="Parcels"><a className="btn-quiet" href={`/api/v1/staff/parcels.csv?${wanted}`} download><Download size={16} aria-hidden />Export CSV</a></Head>
      <Box>
        <form onSubmit={submit} role="search" className="flex flex-wrap items-end gap-3"><Field label="Tracking number, booking reference or phone" className="min-w-0 flex-1 basis-64">{(p) => <input {...p} value={text} onChange={(e) => setText(e.target.value)} className="field" autoComplete="off" />}</Field><button className="btn">Search</button></form>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Field label="Promised from">{(p) => <input {...p} type="date" value={params.get('date_from') ?? ''} onChange={(e) => change('date_from', e.target.value)} className="field" />}</Field>
          <Field label="Promised to">{(p) => <input {...p} type="date" value={params.get('date_to') ?? ''} onChange={(e) => change('date_to', e.target.value)} className="field" />}</Field>
          {pick('station', 'From or to station', (stations.data ?? []).filter((s) => s.kind === 'station').map((s) => [s.code, `${s.name} (${s.code})`]))}
          {pick('service', 'Service', Object.entries(services))}
          {pick('status', 'Status', [['booked', 'Booked'], ['in_transit', 'On its way'], ['out_for_delivery', 'Out for delivery'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']])}
          {pick('late', 'Result', [['true', 'Late only']])}
        </div>
      </Box>
      <Box className="mt-5">
        <Wait q={list}>{(d) => (
          <>
            <p className="mb-3 text-muted" aria-live="polite">{count(d.total)} {d.total === 1 ? 'parcel' : 'parcels'}</p>
            {d.total === 0 ? <div><p>No parcel fits these filters.</p><button type="button" className="btn-quiet mt-4" onClick={() => { setText(''); setParams({}, { state: { q: '' } }) }}>Clear the filters</button></div> : (
              <Scroll label="Parcels"><table className="tbl"><thead><tr><th>Tracking number</th><th>Service</th><th>From</th><th>To</th><th>Promised</th><th>Status</th><th>Result</th></tr></thead>
                <tbody>{d.rows.map((r) => <tr key={r.tracking_no}><td><Link to={`/staff/parcels/${r.tracking_no}`} className="link font-mono">{r.tracking_no}</Link></td><td>{services[r.service]}</td><td>{r.origin}</td><td>{r.dest}</td><td>{shortDate(r.promise_date)}</td><td><Tag is={r.status} /></td><td>{r.result && r.result !== 'cancelled' && <Tag is={r.result} />}</td></tr>)}</tbody></table></Scroll>)}
            <Pages page={d.page} pages={d.pages} go={(n) => { const p = new URLSearchParams(params); p.set('page', String(n)); setParams(p, { state: { q } }); scrollTo(0, 0) }} />
          </>
        )}</Wait>
      </Box>
    </>
  )
}
