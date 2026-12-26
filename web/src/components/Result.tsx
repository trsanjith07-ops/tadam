import { Check, Copy, Printer } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { kilos, shortDate, timeOf, weekdayDate } from '../lib/format'
import type { ScanEvent, Tracking } from '../lib/types'

const place: ScanEvent[][] = [['PICKED_UP'], ['ARRIVED_SORT'], ['DEPARTED_SORT'], ['ARRIVED_STATION', 'OUT_FOR_DELIVERY', 'DELIVERY_FAILED'], ['DELIVERED']]
const stops = ['Picked up', 'Sorted', 'On the road', 'At the station', 'Delivered']

export function statusWords(t: Tracking): { text: string; tone: string } {
  if (t.status === 'delivered') {
    if (!t.result.confirmed) return { text: 'Delivered', tone: 'text-ink' }
    return t.result.on_time ? { text: 'Delivered on time', tone: 'text-ok' } : { text: 'Delivered late', tone: 'text-late' }
  }
  return { text: { booked: 'Booked', in_transit: 'On its way', out_for_delivery: 'Out for delivery', cancelled: 'Cancelled' }[t.status], tone: 'text-ink' }
}
const moving = (t: Tracking) => t.status === 'in_transit' || t.status === 'out_for_delivery'

function sentence(t: Tracking) {
  const promise = `Promised by ${t.promised_time ?? '…'} on ${weekdayDate(t.promise_date)}.`
  if (t.status === 'cancelled') return 'This booking was cancelled before pickup.'
  const done = t.scans.find((s) => s.event === 'DELIVERED')
  if (!done) return t.scans.length ? promise : `${promise} We have not picked it up yet.`
  const base = `Delivered at ${timeOf(done.at)} on ${weekdayDate(done.at)}.`
  return t.result.confirmed ? `${base} ${promise}` : `Delivered. The result is confirmed tonight. ${promise}`
}

const draw = { duration: 0.9, ease: [0.4, 0, 0.2, 1] as const }

/** Desktop: the five stops of the way on one line. */
function Overview({ t }: { t: Tracking }) {
  const still = useReducedMotion()
  const reached = Math.max(-1, ...t.scans.map((s) => place.findIndex((p) => p.includes(s.event))))
  const part = Math.max(0, reached) / (stops.length - 1)
  return (
    <div className="hidden pt-2 pb-4 lg:block" aria-hidden="true">
      <div className="relative mx-[10%] h-9">
        <div className="absolute inset-x-0 top-4 h-1 bg-line" />
        <motion.div className="absolute inset-x-0 top-4 h-1 origin-left bg-trail" initial={{ scaleX: still ? part : 0 }} animate={{ scaleX: part }} transition={still ? { duration: 0 } : draw} />
        {stops.map((s, i) => <span key={s} className={`absolute top-[18px] size-3.5 -translate-1/2 rounded-full border-[3px] ${i <= reached ? 'border-trail bg-white' : 'border-line bg-white'}`} style={{ left: `${i * 25}%` }} />)}
        {reached >= 0 && (
          <motion.div className="absolute top-[18px] right-full w-full" initial={{ x: still ? `${part * 100}%` : '0%' }} animate={{ x: `${part * 100}%` }} transition={still ? { duration: 0 } : draw}>
            {moving(t) && <span className="pulse absolute -top-3 -right-3 size-6 rounded-full bg-trail" />}
            <span className="absolute -top-3 -right-3 size-6 rounded-full border-[5px] border-white bg-trail outline-2 outline-trail" />
          </motion.div>
        )}
      </div>
      <ol className="mt-3 grid grid-cols-5 text-center">{stops.map((s, i) => <li key={s} className={i === reached ? 'font-semibold' : i < reached ? '' : 'text-muted'}>{s}</li>)}</ol>
    </div>
  )
}

function Scans({ t }: { t: Tracking }) {
  const still = useReducedMotion()
  if (!t.scans.length) return <p className="text-muted">There are no scans yet. The first one appears at pickup.</p>
  const days = [...new Set(t.scans.map((s) => shortDate(s.at)))]
  return (
    <div className="relative">
      {/* On phones this list is the trail. On desktop the overview above is, so here the line is quiet. */}
      <motion.div aria-hidden className="absolute top-3 bottom-3 left-[9px] w-[3px] origin-top bg-trail lg:hidden" initial={{ scaleY: still ? 1 : 0 }} animate={{ scaleY: 1 }} transition={still ? { duration: 0 } : draw} />
      {days.map((d) => (
        <section key={d} className="lg:grid lg:grid-cols-[140px_1fr] lg:border-t lg:border-line lg:first-of-type:border-t-0">
          <h4 className="pb-2 pl-10 font-semibold lg:py-4 lg:pl-0">{d}</h4>
          <ol>
            {t.scans.filter((s) => shortDate(s.at) === d).map((s) => {
              const newest = s === t.scans[0]
              return (
                <li key={s.event + s.at} className="relative grid grid-cols-[52px_1fr] gap-x-3 pb-6 pl-10 lg:grid-cols-[72px_1fr] lg:border-t lg:border-line lg:py-4 lg:pl-0 lg:first:border-t-0">
                  {newest && moving(t) && <span aria-hidden className="pulse absolute top-0.5 -left-px size-[23px] rounded-full bg-trail lg:hidden" />}
                  <span aria-hidden className={`absolute top-1 left-0 size-[21px] rounded-full border-[4px] lg:hidden ${newest ? 'border-white bg-trail outline-2 outline-trail' : 'scale-75 border-trail bg-white'}`} />
                  <time dateTime={s.at} className="tabular-nums text-muted">{timeOf(s.at)}</time>
                  <div className="lg:flex lg:justify-between lg:gap-6"><p className={newest ? 'font-semibold' : ''}>{s.text}</p><p className="text-muted lg:text-right">{s.place}</p></div>
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </div>
  )
}

export function Result({ t, compact }: { t: Tracking; compact?: boolean }) {
  const [copied, setCopied] = useState(false)
  const words = statusWords(t)
  const copy = () => navigator.clipboard.writeText(`${location.origin}/track/${t.tracking_no}`).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500) })
  return (
    <article>
      {!compact && (
        <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5">
          <div>
            <p className="font-mono text-lg text-muted">{t.tracking_no}</p>
            <h2 className={`mt-1 text-[38px] leading-[1.1] font-light tracking-tight md:text-[56px] ${words.tone}`}>{words.text}</h2>
            <p className="mt-3 max-w-[60ch] text-lg">{sentence(t)}</p>
          </div>
          <div className="flex gap-3 no-print">
            <button type="button" onClick={copy} className="btn-quiet">{copied ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />}<span aria-live="polite">{copied ? 'Link copied' : 'Copy link'}</span></button>
            <button type="button" onClick={() => print()} className="btn-quiet"><Printer size={17} aria-hidden />Print</button>
          </div>
        </div>
      )}
      {compact && <p className="mb-5">{sentence(t)}</p>}
      <dl className="my-8 grid grid-cols-2 gap-x-6 gap-y-5 border-y border-line py-5 md:grid-cols-4">
        {[['From', t.from_city], ['To', t.to_city], ['Service', t.service.name], ['Weight', kilos(t.weight_g)]].map(([k, v]) => <div key={k}><dt className="text-base text-muted">{k}</dt><dd className="text-xl font-medium">{v}</dd></div>)}
      </dl>
      {!compact && t.status !== 'cancelled' && <Overview t={t} />}
      <h3 className="t-small mt-6 mb-5 lg:mt-8 lg:mb-2">Every scan, newest first</h3>
      <Scans t={t} />
    </article>
  )
}
