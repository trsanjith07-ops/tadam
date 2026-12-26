import { useQuery } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { startTransition, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { MomentArt, ServiceArt, type Moment } from '../../components/art'
import { ArticleText } from '../../components/HelpPanel'
import { NetworkMap } from '../../components/NetworkMap'
import { Photo } from '../../components/Photo'
import { TrackBox } from '../../components/TrackBox'
import { TrailLine } from '../../components/TrailLine'
import { Notice } from '../../components/ui'
import { topQuestions } from '../../content/help'
import { api } from '../../lib/api'
import { count, inDays, longDate, rupees } from '../../lib/format'

const about: Record<string, string> = {
  SUNRISE: 'For what has to be there when the working day begins.',
  DAY: 'For most things you send. It leaves in the evening and is there after lunch.',
  SAVER: 'For parcels that are not in a hurry. It costs the least.',
}
const moments: { kind: Moment; title: string; text: string; drop: string }[] = [
  { kind: 'pickup', title: 'Picked up', text: 'We collect the parcel in the evening and scan it for the first time.', drop: 'lg:pt-20' },
  { kind: 'sort', title: 'Sorted', text: 'At the sort centre it joins the others for its region.', drop: 'lg:pt-0' },
  { kind: 'road', title: 'On the road', text: 'It travels at night, while the roads are quiet.', drop: 'lg:pt-28' },
  { kind: 'station', title: 'At your station', text: 'Early in the morning it reaches the station near you.', drop: 'lg:pt-8' },
  { kind: 'door', title: 'Delivered', text: 'The last scan happens at the door, and you see the time.', drop: 'lg:pt-14' },
]

/** The first screen is drawn first. The rest follows a moment later, in small pieces, so a slow phone reacts at once. */
export function Home() {
  const [rest, setRest] = useState(false)
  useEffect(() => { const t = setTimeout(() => startTransition(() => setRest(true)), 0); return () => clearTimeout(t) }, [])
  return (
    <>
      <title>Tadam: parcels across India, with every scan on the way</title>
      <section className="on-dark relative overflow-hidden bg-forest text-white">
        <Photo name="home" className="absolute inset-0 h-[380px] w-full object-cover object-[60%_20%] md:left-auto md:h-full md:w-[78%] md:object-[50%_25%]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(11_59_52/0)_120px,#0b3b34_370px)] md:bg-[linear-gradient(to_right,#0b3b34_23%,rgb(11_59_52/0.97)_31%,rgb(11_59_52/0.88)_40%,rgb(11_59_52/0.7)_49%,rgb(11_59_52/0.32)_58%,rgb(11_59_52/0)_70%)]" />
        <div className="wrap relative flex min-h-[600px] flex-col justify-end pb-36 md:h-[620px] md:min-h-0 md:justify-center md:pb-24">
          <h1 className="t-hero"><span className="block">Know where it is. </span><span className="block">Know when it arrives.</span></h1>
          <p className="mt-5 max-w-[34ch] text-lg text-white md:text-xl">Send parcels across India and follow every scan on the way.</p>
        </div>
      </section>

      <div className="relative min-h-[3600px] md:min-h-[2900px]">
        <div className="wrap relative z-20 -mt-24"><TrackBox /></div>
        {rest && <Below />}
      </div>
    </>
  )
}

function Below() {
  const company = useQuery({ queryKey: ['company'], queryFn: api.company })
  const services = useQuery({ queryKey: ['services'], queryFn: api.services })
  const stations = useQuery({ queryKey: ['stations'], queryFn: api.stations })
  const day = company.data?.last_day
  return (
    <>
        <TrailLine />

        <section className="section pt-24 md:pt-36" aria-labelledby="services">
          <div className="wrap relative z-20">
            <h2 id="services" className="t-section max-w-[22ch]">Three services. You choose how soon it arrives.</h2>
            {services.isError && <div className="mt-8"><Notice>{services.error.message}</Notice></div>}
            <ul className="mt-8 md:mt-12">
              {(services.data ?? [null, null, null]).map((s, i) => s ? (
                <li key={s.code} className="grid items-center gap-x-10 gap-y-4 border-t border-line py-8 last:border-b md:grid-cols-12">
                  <ServiceArt code={s.code} className="aspect-[16/9] w-full rounded-panel md:col-span-4" />
                  <div className="md:col-span-5">
                    <h3 className="text-[28px] leading-tight font-normal md:text-[34px]">{s.name}</h3>
                    <p className="mt-1 text-lg font-medium">{inDays(s.days)} by {s.promised_time}</p>
                    <p className="mt-2 max-w-[42ch] text-muted">{about[s.code]}</p>
                  </div>
                  <div className="flex items-end justify-between gap-6 md:col-span-3 md:flex-col md:items-end md:text-right">
                    <p className="leading-tight"><span className="text-muted">from</span> <span className="text-[34px] font-light tabular-nums md:text-[44px]">{rupees(s.base_paise)}</span></p>
                    <Link to={`/send?service=${s.code}`} className="link">Send with {s.name}</Link>
                  </div>
                </li>
              ) : <li key={i} className="border-t border-line py-8 last:border-b">{!services.isError && <div className="skeleton h-[200px]" />}</li>)}
            </ul>
          </div>
        </section>

        <section className="section bg-mist" aria-labelledby="route">
          <div className="wrap relative z-20">
            <h2 id="route" className="t-section">How a parcel travels</h2>
            <ol className="mt-12 grid gap-10 pl-12 lg:mt-14 lg:grid-cols-5 lg:gap-6 lg:pl-0">
              {moments.map((m) => (
                <li key={m.kind} className={`relative ${m.drop}`}>
                  <MomentArt kind={m.kind} className="mb-3 w-[104px] lg:mb-5 lg:w-[136px]" />
                  <span data-trail-spot className="z-20 block size-5 rounded-full border-4 border-trail bg-white max-lg:absolute max-lg:top-[76px] max-lg:-left-[46px]" />
                  <h3 className="t-small lg:mt-5">{m.title}</h3>
                  <p className="mt-1 max-w-[34ch] text-muted lg:pr-5">{m.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section data-trail="today" className="section" aria-labelledby="today">
          <div className="wrap relative z-20">
            <h2 id="today" className="t-section">Today at Tadam</h2>
            {company.isError && <div className="mt-8"><Notice>{company.error.message}</Notice></div>}
            {company.isPending && <div className="skeleton mt-8 h-32" />}
            {company.data && !day && <p className="mt-6">No day is finished yet. The first figures appear this evening.</p>}
            {day && (
              <>
                <dl className="mt-8 grid gap-y-6 md:mt-10 md:grid-cols-12 md:gap-x-6">
                  {[[count(day.parcels), 'parcels delivered'], [`${day.on_time_pct.toFixed(1)}%`, 'delivered on time'], [count(company.data!.active_stations), 'active stations']].map(([n, t], i) => (
                    <div key={t} className={`flex flex-col-reverse ${i === 0 ? 'md:col-span-5' : i === 1 ? 'md:col-span-4' : 'md:col-span-3'}`}>
                      <dt className="text-lg text-muted">{t}</dt><dd className="text-[56px] leading-none font-light tracking-tight tabular-nums md:text-[88px]">{n}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-8 text-muted">{longDate(day.day)}. Calculated every evening from delivery scans.</p>
              </>
            )}
          </div>
        </section>

        <section data-trail="map" className="section bg-mist" aria-labelledby="network">
          <div className="wrap relative z-20 grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <h2 id="network" className="t-section max-w-[16ch]">Every station meets at one of two sort centres</h2>
              <p className="mt-5 max-w-[46ch]">Parcels for the south are sorted in Chennai. Parcels for the west and north are sorted in Nagpur. From there each one goes to the station nearest its address.</p>
              <Link to="/locations" className="btn-quiet mt-8">See all locations</Link>
            </div>
            <div className="lg:col-span-6 lg:col-start-7">
              {stations.data ? <NetworkMap stations={stations.data} className="mx-auto h-auto max-h-[680px] w-full" /> : stations.isError ? <Notice>{stations.error.message}</Notice> : <div className="skeleton h-[600px]" />}
            </div>
          </div>
        </section>

        <section className="section pb-28 md:pb-40" aria-labelledby="questions">
          <div className="wrap relative z-20 grid gap-8 lg:grid-cols-12">
            <h2 id="questions" className="t-section max-w-[12ch] lg:col-span-4">Questions people ask us</h2>
            <div className="border-t border-line lg:col-span-8">
              {topQuestions.map((a) => (
                <details key={a.slug} className="group border-b border-line">
                  <summary className="flex items-center justify-between gap-6 py-5 text-xl font-medium hover:text-trail">{a.title}<ChevronDown aria-hidden size={20} className="shrink-0 transition-transform duration-[120ms] group-open:rotate-180" /></summary>
                  <div className="pb-6"><ArticleText article={a} /><Link to={`/help/${a.slug}`} className="link mt-3 inline-block">Read this in Help</Link></div>
                </details>
              ))}
            </div>
          </div>
        </section>
    </>
  )
}
