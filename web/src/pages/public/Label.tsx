import { useMutation } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { Logo } from '../../components/Logo'
import { Field, Notice } from '../../components/ui'
import { api } from '../../lib/api'
import { kilos, shortDate } from '../../lib/format'
import type { Label as LabelData } from '../../lib/types'

function Barcode({ bars, text }: { bars: number[]; text: string }) {
  const total = bars.reduce((a, b) => a + b, 0)
  let x = 10
  return (
    <svg viewBox={`0 0 ${total + 20} 60`} preserveAspectRatio="none" className="h-[22mm] w-full" role="img" aria-label={`Barcode of ${text}`} shapeRendering="crispEdges">
      <rect width={total + 20} height="60" fill="#fff" />
      {bars.map((w, i) => { const at = x; x += w; return i % 2 === 0 ? <rect key={i} x={at} y="0" width={w} height="60" fill="#000" /> : null })}
    </svg>
  )
}

function Sheet({ d }: { d: LabelData }) {
  return (
    <article className="label-sheet flex flex-col border border-ink bg-white text-black" aria-label={`Label for ${d.tracking_no}`}>
      <header className="flex items-center justify-between border-b border-ink p-[4mm]"><Logo className="h-[9mm] w-auto" /><p className="text-[7mm] leading-none font-semibold">{d.service.name}</p></header>
      <section className="border-b border-ink p-[4mm]"><p className="text-[3.2mm]">To</p><p className="text-[5.4mm] leading-tight font-semibold">{d.to.name}</p><p className="mt-[1mm] text-[4mm] leading-snug whitespace-pre-line">{d.to.address}</p><p className="text-[4mm]">{d.to.phone}</p></section>
      <section className="flex items-end justify-between border-b border-ink p-[4mm]"><div><p className="text-[3.2mm]">Delivery station</p><p className="text-[4.4mm] leading-tight font-medium">{d.to.station}, {d.to.city}</p><p className="mt-[1mm] text-[3.6mm]">By {d.promised_time} on {shortDate(d.promise_date)}</p></div><p className="text-[13mm] leading-none font-semibold">{d.to.code}</p></section>
      <section className="flex-1 border-b border-ink p-[4mm] text-[3.6mm] leading-snug"><p>From {d.from.name}, {d.from.station}, {d.from.city}</p><p>{kilos(d.weight_g)}, {d.contents.toLowerCase()}</p>{d.note && <p className="break-words">{d.note}</p>}</section>
      <footer className="px-[2mm] pt-[3mm] pb-[3mm] text-center"><Barcode bars={d.bars} text={d.tracking_no} /><p className="mt-[1mm] font-mono text-[5mm] leading-none">{d.tracking_no}</p><p className="mt-[2mm] text-[2.6mm] leading-none">Demo company, synthetic data</p></footer>
    </article>
  )
}

export function Label() {
  const { trackingNo = '' } = useParams()
  const given = (useLocation().state as { ref?: string } | null)?.ref
  const [ref, setRef] = useState(given ?? '')
  const [error, setError] = useState('')
  const load = useMutation({ mutationFn: (r: string) => api.label(trackingNo, r) })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (given) load.mutate(given) }, [given])
  const submit = (e: FormEvent) => { e.preventDefault(); if (ref.trim()) load.mutate(ref); else setError('Enter the reference from your booking. It starts with TD.') }
  return (
    <div className="wrap section print:p-0">
      <title>{`Label ${trackingNo} | Tadam`}</title>
      <div className="no-print">
        <h1 className="t-page">Parcel label</h1>
        <p className="mt-3 font-mono text-lg text-muted">{trackingNo}</p>
        {load.data ? (
          <>
            {load.data.status === 'cancelled' && <div className="mt-5 max-w-xl"><Notice tone="late">This booking is cancelled. The label is not valid.</Notice></div>}
            <p className="mt-4 max-w-[56ch]">The label is A6. Print it at full size and put it flat on the largest side of the parcel.</p>
            <div className="mt-6 mb-10 flex flex-wrap gap-4"><button type="button" onClick={() => print()} className="btn"><Printer size={18} aria-hidden />Print label</button><Link to={`/track/${trackingNo}`} className="btn-quiet min-h-12">Track this parcel</Link></div>
          </>
        ) : (
          <form onSubmit={submit} noValidate className="mt-8 flex max-w-xl flex-col gap-4 md:flex-row md:items-start">
            <Field label="Booking reference" error={error} hint="The label shows the receiver’s address, so only you can open it." className="flex-1">{(p) => <input {...p} value={ref} onChange={(e) => { setRef(e.target.value); setError('') }} maxLength={20} autoComplete="off" spellCheck={false} className="field font-mono uppercase" />}</Field>
            <button disabled={load.isPending} className="btn md:mt-[31px]">Open label</button>
          </form>
        )}
        {load.isError && <div className="mt-6 max-w-xl"><Notice>{load.error.message}</Notice></div>}
      </div>
      {load.data && <Sheet d={load.data} />}
    </div>
  )
}
