import { useMutation, useQuery } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { openHelp } from '../../components/HelpPanel'
import { Photo } from '../../components/Photo'
import { Result, statusWords } from '../../components/Result'
import { Field, focusFirstProblem, Notice, Tabs } from '../../components/ui'
import { api } from '../../lib/api'
import { readNumbers, timeOf, weekdayDate } from '../../lib/format'

const tabs = [{ key: 'number', label: 'Tracking number' }, { key: 'reference', label: 'Booking reference' }, { key: 'proof', label: 'Proof of delivery' }] as const
type Key = (typeof tabs)[number]['key']

function NumberForm({ start }: { start: string[] }) {
  const go = useNavigate()
  const [text, setText] = useState(start.join('\n'))
  const [error, setError] = useState('')
  const form = useRef<HTMLFormElement>(null)
  const examples = useQuery({ queryKey: ['examples'], queryFn: api.examples })
  const key = start.join('\n')
  useEffect(() => setText(key), [key])
  const problem = () => { const n = readNumbers(text).length; return !n ? 'Enter at least one tracking number. It starts with TDM.' : n > 10 ? `You entered ${n} numbers. Please track up to 10 at once.` : '' }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const bad = problem()
    setError(bad)
    if (bad) return focusFirstProblem(form.current)
    const n = readNumbers(text)
    go(n.length === 1 ? `/track/${encodeURIComponent(n[0]!)}` : `/track?numbers=${n.map(encodeURIComponent).join(',')}`)
  }
  const sample = [['On its way', examples.data?.on_its_way], ['On time', examples.data?.on_time], ['Late', examples.data?.late]].filter((x): x is [string, string] => Boolean(x[1]))
  return (
    <div className="grid gap-8 pt-7 lg:grid-cols-12">
      <form ref={form} onSubmit={submit} noValidate className="flex flex-col gap-4 md:flex-row md:items-start lg:col-span-8">
        <Field label="Tracking number" error={error} hint="Up to 10 numbers, one on each line." className="flex-1">{(p) => <textarea {...p} value={text} onChange={(e) => { setText(e.target.value); setError('') }} onBlur={() => text && setError(problem())} rows={Math.min(10, Math.max(start.length === 1 ? 1 : 3, text.split('\n').length))} placeholder="TDM000000000" spellCheck={false} autoComplete="off" className="field resize-none py-2.5 font-mono" />}</Field>
        <button className="btn md:mt-[31px] md:min-w-36">Track</button>
      </form>
      {sample.length > 0 && (
        <div className="lg:col-span-4 lg:border-l lg:border-line lg:pl-8">
          <h2 className="font-medium">No number? Try one of these</h2>
          <ul className="mt-1">{sample.map(([w, n]) => <li key={n} className="flex items-baseline gap-3 py-0.5"><Link to={`/track/${n}`} className="link font-mono text-base">{n}</Link><span className="text-base text-muted">{w}</span></li>)}</ul>
        </div>
      )}
    </div>
  )
}

/** Reference or number, plus the last 4 digits of a phone number. */
function DigitsForm({ kind }: { kind: 'reference' | 'proof' }) {
  const [v, setV] = useState({ code: '', digits: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const form = useRef<HTMLFormElement>(null)
  const isRef = kind === 'reference'
  const byRef = useMutation({ mutationFn: () => api.reference(v.code, v.digits) })
  const proof = useMutation({ mutationFn: () => api.proof(v.code, v.digits) })
  const ask = isRef ? byRef : proof
  const problems = () => ({
    code: v.code.trim() ? '' : isRef ? 'Enter the reference from your booking. It starts with TD.' : 'Enter the tracking number. It starts with TDM.',
    digits: /^\d{4}$/.test(v.digits) ? '' : 'Enter exactly 4 digits.',
  })
  const leave = (k: 'code' | 'digits') => () => { if (v[k]) setErrors((e) => ({ ...e, [k]: problems()[k] })) }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const bad = problems()
    setErrors(bad)
    if (bad.code || bad.digits) return focusFirstProblem(form.current)
    ask.mutate()
  }
  return (
    <div className="pt-7">
      <form ref={form} onSubmit={submit} noValidate className="flex flex-col gap-5 md:flex-row md:items-start">
        <Field label={isRef ? 'Booking reference' : 'Tracking number'} error={errors.code} className="flex-1">{(p) => <input {...p} value={v.code} onChange={(e) => { setV({ ...v, code: e.target.value }); setErrors({ ...errors, code: '' }) }} onBlur={leave('code')} maxLength={20} autoComplete="off" spellCheck={false} className="field font-mono uppercase" />}</Field>
        <Field label={isRef ? 'Last 4 digits of the sender’s phone' : 'Last 4 digits of the receiver’s phone'} error={errors.digits} className="flex-1">{(p) => <input {...p} value={v.digits} onChange={(e) => { setV({ ...v, digits: e.target.value.replace(/\D/g, '').slice(0, 4) }); setErrors({ ...errors, digits: '' }) }} onBlur={leave('digits')} inputMode="numeric" autoComplete="off" className="field font-mono" />}</Field>
        <button className="btn md:mt-[31px] md:min-w-44" disabled={ask.isPending}>{isRef ? 'Find parcel' : 'Show proof'}</button>
      </form>
      <div aria-live="polite">
        {ask.isError && <div className="mt-6"><Notice>{ask.error.message}</Notice></div>}
        {isRef && byRef.data && <div className="mt-12"><Result key={byRef.data.tracking_no} t={byRef.data} /></div>}
        {!isRef && proof.data && (
          <div className="mt-10 max-w-3xl border-t border-line pt-6">
            <p className="font-mono text-muted">{proof.data.tracking_no}</p>
            <h2 className="t-section mt-1">Delivered at {timeOf(proof.data.delivered_at)} on {weekdayDate(proof.data.delivered_at)}</h2>
            <dl className="mt-5 grid grid-cols-2 gap-6"><div><dt className="text-base text-muted">Received by</dt><dd className="text-xl font-medium">{proof.data.receiver}</dd></div><div><dt className="text-base text-muted">Station</dt><dd className="text-xl font-medium">{proof.data.station}</dd></div></dl>
          </div>
        )}
      </div>
    </div>
  )
}

function Answers({ numbers }: { numbers: string[] }) {
  const q = useQuery({ queryKey: ['track', numbers], queryFn: () => api.track(numbers), enabled: numbers.length > 0 })
  if (!numbers.length) return null
  const missing = (n: string) => `We cannot find ${n}. Check the number on your receipt.`
  return (
    <section aria-label="Tracking result" aria-live="polite" className="wrap pt-12 md:pt-16">
      {q.isPending && <div aria-label="Loading"><div className="skeleton h-6 w-40" /><div className="skeleton mt-3 h-14 max-w-md" /><div className="skeleton mt-10 h-24" /><div className="skeleton mt-8 h-64" /></div>}
      {q.isError && <><Notice>{q.error.message}</Notice><button type="button" onClick={() => q.refetch()} className="btn-quiet mt-4">Try again</button></>}
      {q.data?.length === 1 && (q.data[0]!.found ? <Result key={q.data[0]!.tracking_no} t={q.data[0]!} /> : (
        <div className="max-w-2xl"><h2 className="t-section break-words">{missing(q.data[0]!.tracking_no)}</h2><p className="mt-4">A tracking number is TDM and nine digits. If it looks right, the parcel may not be booked yet.</p><button type="button" onClick={() => openHelp('find-your-tracking-number')} className="btn-quiet mt-6">Where to find the number</button></div>
      ))}
      {q.data && q.data.length > 1 && (
        <>
          <h2 className="t-section mb-5">{q.data.length} parcels</h2>
          <div className="border-t border-line">
            {q.data.map((t) => t.found ? (
              <details key={t.tracking_no} className="group border-b border-line open:pb-8">
                <summary className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 py-4 hover:bg-mist md:grid-cols-[180px_1fr_1fr_auto] md:px-3">
                  <span className="font-mono text-base">{t.tracking_no}</span>
                  <span className={`font-semibold max-md:row-start-2 ${statusWords(t).tone}`}>{statusWords(t).text}</span>
                  <span className="text-muted max-md:row-start-3">{t.from_city} to {t.to_city}</span>
                  <ChevronDown aria-hidden size={20} className="transition-transform duration-[120ms] group-open:rotate-180 max-md:row-span-3 max-md:row-start-1 max-md:col-start-2" />
                </summary>
                <div className="pt-4 md:px-3"><Result t={t} compact /></div>
              </details>
            ) : <p key={t.tracking_no} className="border-b border-line py-4 break-words md:px-3">{missing(t.tracking_no)}</p>)}
          </div>
        </>
      )}
    </section>
  )
}

export function Track() {
  const { trackingNo } = useParams()
  const [search] = useSearchParams()
  const go = useNavigate()
  const by = search.get('by')
  const tab: Key = by === 'reference' || by === 'proof' ? by : 'number'
  const numbers = readNumbers(trackingNo ?? search.get('numbers') ?? '').slice(0, 10)
  return (
    <>
      <title>{numbers.length === 1 ? `${numbers[0]} | Track a parcel | Tadam` : 'Track a parcel | Tadam'}</title>
      <section className="on-dark relative overflow-hidden bg-forest text-white no-print">
        <Photo name="track" className="absolute inset-y-0 right-0 h-full w-full object-cover object-[50%_30%] md:w-[62%] md:object-[50%_35%]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(11_59_52/0)_25%,rgb(11_59_52/0.85)_60%,#0b3b34_82%)] md:bg-[linear-gradient(to_right,#0b3b34_38%,rgb(11_59_52/0.92)_43%,rgb(11_59_52/0.55)_51%,rgb(11_59_52/0.18)_59%,rgb(11_59_52/0)_66%)]" />
        <div className="wrap relative flex h-[300px] flex-col justify-end pb-6 md:h-[340px] md:justify-center md:pb-0">
          <h1 className="t-page">Track a parcel</h1>
          <p className="mt-3 max-w-[44ch] text-lg text-pretty md:text-xl">See every scan, with the place and the time.</p>
        </div>
      </section>
      <div className="wrap pt-3 no-print">
        <Tabs tabs={[...tabs]} active={tab} label="Ways to track" onChange={(k) => go(k === 'number' ? '/track' : `/track?by=${k}`)}>
          {tab === 'number' ? <NumberForm start={numbers} /> : <DigitsForm key={tab} kind={tab} />}
        </Tabs>
      </div>
      {tab === 'number' && <Answers numbers={numbers} />}
      <div className="h-20 md:h-28" />
    </>
  )
}
