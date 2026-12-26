import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Field } from '../../components/ui'
import { ApiError } from '../../lib/api'
import { dayAndTime, kilos, longDate, rupees, timeOf } from '../../lib/format'
import { staff, useStaff, type Me, type Parcel as ParcelData, type StationRow } from '../../lib/staff'
import { Box, Confirm, Head, Scroll, Tag, Wait } from './parts'

const local = (iso: string) => iso.slice(0, 16)

function AddScan({ p, close }: { p: ParcelData; close: () => void }) {
  const stations = useStaff<StationRow[]>('/stations')
  const client = useQueryClient()
  const first = p.next_scans[0]!.event
  const place = (e: string) => (e === 'PICKED_UP' ? p.origin_station : e.endsWith('_SORT') ? (p.scans.find((s) => s.event === 'ARRIVED_SORT')?.station ?? '') : p.dest_station)
  const [v, setV] = useState({ event: first, station: place(first), event_at: local(p.company_time) })
  const save = useMutation({ mutationFn: () => staff<ParcelData>('POST', `/parcels/${p.tracking_no}/scans`, { ...v, event_at: v.event_at || null }), onSuccess: () => { void client.invalidateQueries({ queryKey: ['staff'] }); close() } })
  const errors = save.error instanceof ApiError ? save.error.fields : {}
  const name = stations.data?.find((s) => s.code === v.station)?.name
  return (
    <Confirm title={`Add a scan to ${p.tracking_no}`} action="Add scan" busy={save.isPending} error={save.error?.message} onConfirm={() => save.mutate()} onClose={close}>
      <Field label="Scan" error={errors.event}>{(x) => <select {...x} className="field" value={v.event} onChange={(e) => setV({ ...v, event: e.target.value, station: place(e.target.value) })}>{p.next_scans.map((n) => <option key={n.event} value={n.event}>{n.text}</option>)}</select>}</Field>
      <Field label="Station" error={errors.station}>{(x) => <select {...x} className="field" value={v.station} onChange={(e) => setV({ ...v, station: e.target.value })}><option value="">Choose a station</option>{stations.data?.filter((s) => s.active).map((s) => <option key={s.code} value={s.code}>{s.name} ({s.code})</option>)}</select>}</Field>
      <Field label="Time in India" hint={`The company time is ${dayAndTime(p.company_time)}.`} error={errors.event_at}>{(x) => <input {...x} type="datetime-local" className="field" value={v.event_at} onChange={(e) => setV({ ...v, event_at: e.target.value })} />}</Field>
      <p>This adds “{p.next_scans.find((n) => n.event === v.event)?.text}”{name && ` at ${name}`} under your name. A scan cannot be changed or removed later.</p>
    </Confirm>
  )
}

const Rows = ({ rows }: { rows: [string, React.ReactNode][] }) => <dl className="border-t border-line">{rows.map(([k, v]) => <div key={k} className="grid grid-cols-[120px_1fr] gap-3 border-b border-line py-2"><dt className="text-muted">{k}</dt><dd className="break-words">{v}</dd></div>)}</dl>

export function Parcel({ me }: { me: Me }) {
  const { no = '' } = useParams()
  const q = useStaff<ParcelData>(`/parcels/${encodeURIComponent(no)}`)
  const [add, setAdd] = useState(false)
  return (
    <Wait q={q} tall="h-[500px]">{(p) => (
      <>
        <Head title={p.tracking_no} note={<span className="inline-flex flex-wrap items-center gap-2"><Tag is={p.status} />{p.result && <Tag is={p.result.on_time ? 'on time' : 'late'} />}</span>}>
          <div className="flex flex-wrap gap-3">{me.role !== 'engineer' && p.next_scans.length > 0 && <button type="button" className="btn" onClick={() => setAdd(true)}>Add scan</button>}<Link className="btn-quiet" to={`/track/${p.tracking_no}`}>Public page</Link></div>
        </Head>
        {add && <AddScan p={p} close={() => setAdd(false)} />}
        <div className="grid gap-5 xl:grid-cols-3">
          <Box title="Parcel"><Rows rows={[['From', <Link className="link" to={`/staff/stations/${p.origin_station}`}>{p.origin_name}, {p.origin_city}</Link>], ['To', <Link className="link" to={`/staff/stations/${p.dest_station}`}>{p.dest_name}, {p.dest_city}</Link>], ['Service', p.service_name], ['Weight', kilos(p.weight_g)], ['Price', rupees(p.price_paise)], ['Contents', p.contents], ...(p.note ? [['Note', p.note] as [string, string]] : []), ['Booked', dayAndTime(p.booked_at)], ['Booked on', p.source === 'website' ? 'The website' : 'Generated data'], ['Reference', <span className="font-mono">{p.booking_ref}</span>]]} /></Box>
          <Box title="Sender and receiver"><Rows rows={[['Sender', p.sender_name], ['Phone', p.sender_phone], ['Address', p.sender_address], ['Receiver', p.receiver_name], ['Phone ', p.receiver_phone], ['Address ', p.receiver_address]]} /></Box>
          <Box title="Result of the pipeline">{p.result ? <Rows rows={[['Result', <Tag is={p.result.on_time ? 'on time' : 'late'} />], ['Promised', `${longDate(p.promise_date)}, ${p.result.promised_time}`], ['Delivered', `${longDate(p.result.delivered_at)}, ${timeOf(p.result.delivered_at)}`], ['Station', p.result.delivery_station]]} /> : <p className="text-muted">{p.status === 'delivered' ? 'There is no result yet. It comes with the next pipeline run.' : `Promised for ${longDate(p.promise_date)}. The result comes after the delivery.`}</p>}</Box>
        </div>
        <Box title="Scans, newest first" className="mt-5">
          {p.scans.length ? <Scroll label="Scans"><table className="tbl"><thead><tr><th>Scan</th><th>Station</th><th>Time</th><th>Received</th><th>Batch</th><th>Recorded by</th></tr></thead><tbody>{p.scans.map((s) => <tr key={s.id}><td className="font-medium">{s.text}</td><td>{s.station_name} ({s.station})</td><td>{dayAndTime(s.event_at)}</td><td>{dayAndTime(s.received_at)}</td><td>{s.batch_id}</td><td>{s.recorded_by}</td></tr>)}</tbody></table></Scroll> : <p className="text-muted">{p.status === 'cancelled' ? 'This booking was cancelled before pickup.' : 'There are no scans yet. The first one comes at pickup.'}</p>}
        </Box>
      </>
    )}</Wait>
  )
}
