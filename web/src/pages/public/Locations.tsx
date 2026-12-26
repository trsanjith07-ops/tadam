import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { NetworkMap } from '../../components/NetworkMap'
import { PageHero, PageTitle } from '../../components/PageHero'
import { Field, Notice } from '../../components/ui'
import { api } from '../../lib/api'
import { inDays, timeOf } from '../../lib/format'
import type { Station } from '../../lib/types'

/** The real time in India, not the company date. */
function useIndiaTime() {
  const [now, setNow] = useState(() => timeOf(new Date().toISOString()))
  useEffect(() => { const t = setInterval(() => setNow(timeOf(new Date().toISOString())), 20_000); return () => clearInterval(t) }, [])
  return now
}
function OpenNow({ s, now }: { s: Pick<Station, 'opens' | 'closes' | 'kind'>; now: string }) {
  if (s.kind === 'sort_centre') return <span className="text-muted">No counter</span>
  const open = now >= s.opens && now < s.closes
  return <span className={`font-medium ${open ? 'text-ok' : 'text-muted'}`}>{open ? 'Open now' : 'Closed now'}</span>
}

export function Locations() {
  const q = useQuery({ queryKey: ['stations'], queryFn: api.stations })
  const [city, setCity] = useState('')
  const now = useIndiaTime()
  const found = (q.data ?? []).filter((s) => `${s.city} ${s.name}`.toLowerCase().includes(city.trim().toLowerCase()))
  const cities = [...new Set(found.map((s) => s.city))]
  return (
    <>
      <title>Locations | Tadam</title>
      <PageHero photo="locations" title="Our stations">Bring a parcel, or collect one that waits for you.</PageHero>
      <div className="wrap section grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <Field label="Search by city or area" className="max-w-md">{(p) => <input {...p} type="search" value={city} onChange={(e) => setCity(e.target.value)} placeholder="For example: Chennai" className="field" />}</Field>
          <p className="mt-3 text-base text-muted" aria-live="polite">{q.data && `${found.length} ${found.length === 1 ? 'location' : 'locations'}. It is ${now} in India.`}</p>
          {q.isPending && <div className="skeleton mt-6 h-96" />}
          {q.isError && <div className="mt-6"><Notice>{q.error.message}</Notice></div>}
          {q.data && !found.length && <div className="mt-8"><p>We have no station with this name yet.</p><button type="button" onClick={() => setCity('')} className="btn-quiet mt-4">Show all locations</button></div>}
          {cities.map((c) => (
            <section key={c} className="mt-8"><h2 className="t-small">{c}</h2>
              <ul className="mt-2 border-t border-line">{found.filter((s) => s.city === c).map((s) => (
                <li key={s.code} className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 border-b border-line py-3.5"><Link to={`/locations/${s.code}`} className="link">{s.name}</Link><OpenNow s={s} now={now} /><span className="col-span-2 text-base text-muted">{s.kind === 'station' ? `Every day ${s.opens} to ${s.closes}` : 'Parcels are sorted here at night'}</span></li>))}</ul>
            </section>
          ))}
        </div>
        <div className="lg:col-span-6"><div className="sticky top-24 rounded-panel bg-mist p-4 md:p-8">{q.data ? <NetworkMap stations={q.data} active={cities.length === 1 ? cities[0] : undefined} className="mx-auto h-auto max-h-[660px] w-full" /> : <div className="h-[600px]" />}</div></div>
      </div>
    </>
  )
}

export function Location() {
  const { code = '' } = useParams()
  const q = useQuery({ queryKey: ['station', code], queryFn: () => api.station(code) })
  const now = useIndiaTime()
  const s = q.data
  if (q.isPending) return <div className="wrap section"><div className="skeleton h-14 max-w-md" /><div className="skeleton mt-8 h-64" /></div>
  if (!s) return <><PageTitle title="We cannot find this station">{q.error?.message}</PageTitle><div className="wrap pt-6 pb-24"><Link to="/locations" className="btn-quiet">See all locations</Link></div></>
  return (
    <>
      <title>{`${s.name}, ${s.city} | Tadam`}</title>
      <PageTitle title={s.name}>{s.address}</PageTitle>
      <div className="wrap pt-8 pb-24">
        {s.merged_into ? (
          <div className="max-w-2xl"><p className="text-xl">Now part of <Link to={`/locations/${s.merged_into.code}`} className="link">{s.merged_into.name}</Link>.</p><p className="mt-3 text-muted">This station is closed. Parcels for this area go to {s.merged_into.name}.</p></div>
        ) : (
          <>
            <dl className="grid gap-x-10 gap-y-7 border-y border-line py-7 md:grid-cols-3 [&_dd]:text-xl [&_dt]:text-muted">
              <div><dt>{s.kind === 'station' ? 'Opening hours' : 'Work here'}</dt><dd>{s.kind === 'station' ? `Every day ${s.opens} to ${s.closes}` : 'Day and night, no counter'}</dd></div>
              <div><dt>At the moment</dt><dd><OpenNow s={s} now={now} /></dd></div>
              <div><dt>Station code</dt><dd className="font-mono">{s.code}</dd></div>
            </dl>
            {s.promised_times.length > 0 && <><h2 className="t-section mt-14">Parcels to this area arrive</h2><ul className="mt-5 max-w-xl border-t border-line">{s.promised_times.map((p) => <li key={p.service} className="flex justify-between border-b border-line py-3.5"><span className="font-medium">{p.service}</span><span>{inDays(p.days)} by {p.time}</span></li>)}</ul></>}
            {s.kind === 'station' && <div className="mt-10 flex flex-wrap gap-4"><Link to={`/send?from=${s.code}`} className="btn">Send from here</Link><Link to="/locations" className="btn-quiet min-h-12">All locations</Link></div>}
          </>
        )}
      </div>
    </>
  )
}
