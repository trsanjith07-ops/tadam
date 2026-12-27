import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Field, Notice } from '../../components/ui'
import { ApiError } from '../../lib/api'
import { shortDate } from '../../lib/format'
import { staff, useStaff, type Me, type StationFull, type StationRow } from '../../lib/staff'
import { Box, Confirm, Head, Scroll, Wait } from './parts'

export function Stations({ me }: { me: Me }) {
  const q = useStaff<StationRow[]>('/stations')
  return (
    <>
      <Head title="Stations">{me.role !== 'engineer' && <Link to="/staff/stations/merge" className="btn">Merge two stations</Link>}</Head>
      <Box><Wait q={q}>{(d) => <Scroll label="Stations"><table className="tbl"><thead><tr><th>Station</th><th>Code</th><th>City</th><th>Hours</th><th className="num">Parcels, last day</th><th className="num">Late</th><th>State</th></tr></thead>
        <tbody>{d.map((s) => <tr key={s.code} className={s.active ? '' : 'text-muted'}><td><Link className="link" to={`/staff/stations/${s.code}`}>{s.name}</Link></td><td className="font-mono">{s.code}</td><td>{s.city}</td><td>{s.kind === 'station' ? `${s.opens} to ${s.closes}` : 'Sort centre'}</td><td className="num">{s.kind === 'station' && s.active ? s.last_day : ''}</td><td className="num">{s.kind === 'station' && s.active ? s.late : ''}</td><td>{s.active ? 'Active' : s.merged_into ? `Closed, now ${s.merged_into}` : 'Closed'}</td></tr>)}</tbody></table></Scroll>}</Wait></Box>
    </>
  )
}

function Edit({ s }: { s: StationFull }) {
  const start = { opens: s.opens, closes: s.closes, ...Object.fromEntries(s.promised_times.map((t) => [t.service, t.time])) } as Record<string, string>
  const [v, setV] = useState(start)
  const [ask, setAsk] = useState(false)
  const client = useQueryClient()
  const label = (k: string) => ({ opens: 'Opens', closes: 'Closes' })[k] ?? `${s.promised_times.find((t) => t.service === k)!.name}, promised by`
  const changed = Object.keys(start).filter((k) => v[k] !== start[k])
  const save = useMutation({
    mutationFn: () => staff('PATCH', `/stations/${s.code}`, { ...(v.opens !== s.opens && { opens: v.opens }), ...(v.closes !== s.closes && { closes: v.closes }), promised_times: Object.fromEntries(changed.filter((k) => k !== 'opens' && k !== 'closes').map((k) => [k, v[k]])) }),
    onSuccess: () => { setAsk(false); void client.invalidateQueries() },
  })
  const errors = save.error instanceof ApiError ? save.error.fields : {}
  return (
    <>
    <form onSubmit={(e) => { e.preventDefault(); if (changed.length) setAsk(true) }}>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">{Object.keys(start).map((k) => <Field key={k} label={label(k)} error={errors[k] ?? errors[`promised_times.${k}`]}>{(p) => <input {...p} type="time" required className="field" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</Field>)}</div>
      <button className="btn mt-5" disabled={!changed.length}>Save changes</button>
      {save.isSuccess && !changed.length && <div className="mt-4"><Notice tone="ok">Saved, and written to the change log.</Notice></div>}
    </form>
    {/* The dialog is a form too. Inside the form above, the browser would load the page again and save nothing. */}
    {ask && <Confirm title={`Change ${s.name}?`} action="Save changes" busy={save.isPending} error={save.error?.message} onConfirm={() => save.mutate()} onClose={() => { setAsk(false); save.reset() }}>
        <ul className="list-disc pl-5">{changed.map((k) => <li key={k}>{label(k)}: {start[k]} becomes {v[k]}</li>)}</ul>{changed.some((k) => k !== 'opens' && k !== 'closes') && <p>The next pipeline run calculates every day with the new promised times.</p>}</Confirm>}
    </>
  )
}

export function Station({ me }: { me: Me }) {
  const { code = '' } = useParams()
  const q = useStaff<StationFull>(`/stations/${encodeURIComponent(code)}`)
  return (
    <Wait q={q}>{(s) => (
      <>
        <Head title={s.name} note={`${s.code}, ${s.city}, ${s.kind === 'station' ? 'station' : 'sort centre'}${s.active ? '' : ', closed'}`}><Link to="/staff/stations" className="btn-quiet">All stations</Link></Head>
        <div className="grid gap-5">
          {s.merged_into && <Box><p>This station is now part of <Link className="link" to={`/staff/stations/${s.merged_into}`}>{s.merged_into}</Link>. Its earlier parcels and scans stay as they were.</p></Box>}
          {s.merged_from.length > 0 && <Box><p>Made from {s.merged_from.map((c, i) => <span key={c}>{i > 0 && ' and '}<Link className="link" to={`/staff/stations/${c}`}>{c}</Link></span>)}. It keeps the promised times of {s.times_from}.</p></Box>}
          <Box title={s.kind === 'station' ? 'Hours and promised times' : 'Hours'}>
            {me.role !== 'engineer' && s.active ? <Edit key={JSON.stringify([s.opens, s.closes, s.promised_times])} s={s} /> : <dl className="grid grid-cols-2 gap-4 md:grid-cols-5 [&_dt]:text-muted"><div><dt>Opens</dt><dd className="text-lg">{s.opens}</dd></div><div><dt>Closes</dt><dd className="text-lg">{s.closes}</dd></div>{s.promised_times.map((t) => <div key={t.service}><dt>{t.name}, promised by</dt><dd className="text-lg">{t.time}</dd></div>)}</dl>}
          </Box>
          {s.kind === 'station' && <Box title="Deliveries, last 14 days">{s.volume.length ? <Scroll label="Deliveries by day"><table className="tbl"><thead><tr><th>Day</th><th className="num">Parcels</th><th className="num">Late</th></tr></thead><tbody>{s.volume.map((v) => <tr key={v.day}><td>{shortDate(v.day)}</td><td className="num">{v.parcels}</td><td className="num">{v.late}</td></tr>)}</tbody></table></Scroll> : <p className="text-muted">No parcels were delivered from here yet. The first ones come when the day is closed.</p>}</Box>}
        </div>
      </>
    )}</Wait>
  )
}
