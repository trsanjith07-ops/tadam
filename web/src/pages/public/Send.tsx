import { useMutation, useQuery } from '@tanstack/react-query'
import { Check, ChevronDown } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { PageHero } from '../../components/PageHero'
import { Field, focusFirstProblem, Notice } from '../../components/ui'
import { api, ApiError } from '../../lib/api'
import { kilos, rupees, weekdayDate } from '../../lib/format'
import type { Booked, Quote, Station } from '../../lib/types'

const steps = ['Route and parcel', 'Service', 'Details', 'Check and book']
const sizes = ['Fits in a letterbox', 'Shoe box', 'Suitcase', 'Larger']
const blank = {
  fromCity: '', from: '', toCity: '', to: '', weight: '', size: '', contents: '', service: '',
  sName: '', sPhone: '', sAddress: '', rName: '', rPhone: '', rAddress: '', note: '', agreed: false,
}
type Form = typeof blank
type Key = keyof Form
const phoneOk = (v: string) => /^(\+91|0091|0)?[6-9]\d{9}$/.test(v.replace(/[\s()-]/g, ''))
const serverNames: Record<string, Key> = {
  from_station: 'from', to_station: 'to', weight_g: 'weight', service: 'service', contents: 'contents', 'sender.name': 'sName', 'sender.phone': 'sPhone', 'sender.address': 'sAddress',
  'receiver.name': 'rName', 'receiver.phone': 'rPhone', 'receiver.address': 'rAddress', note: 'note', agreed: 'agreed',
}
const stepOf = (k: Key) => (['fromCity', 'from', 'toCity', 'to', 'weight', 'size', 'contents'].includes(k) ? 0 : k === 'service' ? 1 : k === 'agreed' ? 3 : 2)

function problems(v: Form, step: number): Partial<Record<Key, string>> {
  const e: Partial<Record<Key, string>> = {}
  if (step === 0) {
    if (!v.fromCity) e.fromCity = 'Choose a city.'
    else if (!v.from) e.from = 'Choose a station area.'
    if (!v.toCity) e.toCity = 'Choose a city.'
    else if (!v.to) e.to = 'Choose a station area.'
    else if (v.to === v.from) e.to = 'Choose a different station from the one you send from.'
    if (!(Number(v.weight) >= 0.1 && Number(v.weight) <= 30)) e.weight = 'Enter a weight from 0.1 to 30 kg.'
    if (!v.contents) e.contents = 'Choose what is in the parcel.'
  }
  if (step === 1 && !v.service) e.service = 'Choose one of the three services.'
  if (step === 2) {
    for (const [n, p, a, who] of [['sName', 'sPhone', 'sAddress', 'sender'], ['rName', 'rPhone', 'rAddress', 'receiver']] as const) {
      if (!v[n].trim()) e[n] = `Enter the name of the ${who}.`
      if (!phoneOk(v[p])) e[p] = 'Enter an Indian mobile number with 10 digits.'
      if (!v[a].trim()) e[a] = `Enter the address of the ${who}.`
    }
  }
  if (step === 3 && !v.agreed) e.agreed = 'Please agree to the rules before you book.'
  return e
}

function Progress({ step, go }: { step: number; go: (n: number) => void }) {
  const still = useReducedMotion()
  const part = step / (steps.length - 1)
  return (
    <nav aria-label="Booking steps" className="relative">
      <div className="absolute top-[11px] right-[12.5%] left-[12.5%] h-1 bg-line"><motion.div className="h-full origin-left bg-trail" initial={false} animate={{ scaleX: part }} transition={{ duration: still ? 0 : 0.4 }} /></div>
      <ol className="relative grid grid-cols-4 text-center">
        {steps.map((s, i) => (
          <li key={s} aria-current={i === step ? 'step' : undefined}>
            <button type="button" disabled={i >= step} onClick={() => go(i)} className="group w-full disabled:cursor-default">
              <span className={`mx-auto grid size-[26px] place-items-center rounded-full border-4 ${i < step ? 'border-trail bg-trail text-white' : i === step ? 'border-trail bg-white' : 'border-line bg-white'}`}>{i < step && <Check size={14} strokeWidth={3} aria-hidden />}</span>
              <span className={`mt-2 block text-[15px] leading-tight md:text-base ${i === step ? 'font-semibold' : 'text-muted'} group-enabled:group-hover:underline`}>{s}{i < step && <span className="sr-only">, done, go back</span>}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="grid gap-x-6 border-b border-line py-3.5 md:grid-cols-[180px_1fr]"><dt className="text-muted">{label}</dt><dd className="font-medium break-words">{children}</dd></div>
}

function Done({ b, form, place }: { b: Booked; form: Form; place: (code: string) => string }) {
  const title = useRef<HTMLHeadingElement>(null)
  const go = useNavigate()
  const [ask, setAsk] = useState(false)
  const cancel = useMutation({ mutationFn: () => api.cancel(b.tracking_no, b.booking_ref), onSuccess: () => setAsk(false) })
  useEffect(() => { title.current?.focus(); scrollTo(0, 0) }, [])
  if (cancel.isSuccess) return <div className="wrap section"><h1 className="t-page">Your booking is cancelled</h1><p className="mt-4">We will not come to pick up {b.tracking_no}. There is nothing to pay.</p><Link to="/" className="btn mt-8">Go to the home page</Link></div>
  return (
    <div className="wrap section">
      <h1 ref={title} tabIndex={-1} className="t-page outline-none">Your parcel is booked</h1>
      <dl className="mt-8 grid gap-x-10 gap-y-6 border-y border-line py-7 md:grid-cols-3">
        <div><dt className="text-muted">Tracking number</dt><dd className="font-mono text-[26px]">{b.tracking_no}</dd></div>
        <div><dt className="text-muted">Booking reference</dt><dd className="font-mono text-[26px]">{b.booking_ref}</dd></div>
        <div><dt className="text-muted">To pay at pickup</dt><dd className="text-[26px]">{rupees(b.price_paise)}</dd></div>
      </dl>
      <p className="mt-5 max-w-[64ch] font-medium">Please write down the booking reference. You need it to print the label or to cancel.</p>
      <div className="mt-7 flex flex-wrap gap-4">
        <button type="button" onClick={() => go(`/label/${b.tracking_no}`, { state: { ref: b.booking_ref } })} className="btn">Print label</button>
        <Link to={`/track/${b.tracking_no}`} className="btn-quiet min-h-12">Track this parcel</Link>
      </div>
      <h2 className="t-section mt-16">What happens next</h2>
      <ol className="mt-5 max-w-[64ch] list-decimal space-y-3 pl-6">
        <li>Print the label and put it flat on the largest side of the parcel.</li>
        <li>We pick up the parcel at {form.sAddress.trim()} at about 17:00 on the next company day. You pay then.</li>
        <li>It arrives in {place(form.to)} on {weekdayDate(b.promise_date)}. You can follow every scan.</li>
      </ol>
      <div className="mt-14 border-t border-line pt-6">
        {!ask ? <button type="button" onClick={() => setAsk(true)} className="link">Cancel this booking</button> : (
          <div className="max-w-xl"><p className="font-medium">Cancel {b.tracking_no}? This cannot be undone. You would have to book again.</p>
            <div className="mt-4 flex gap-4"><button type="button" onClick={() => cancel.mutate()} disabled={cancel.isPending} className="btn">Cancel booking</button><button type="button" onClick={() => setAsk(false)} className="btn-quiet min-h-12">Keep it</button></div></div>
        )}
        {cancel.isError && <div className="mt-4"><Notice>{cancel.error.message}</Notice></div>}
      </div>
    </div>
  )
}

function Services({ quotes, v, choose, error }: { quotes: Quote[]; v: Form; choose: (code: string) => void; error?: string }) {
  return (
    <fieldset aria-describedby={error ? 'service-note' : undefined}>
      <legend className="t-section">Choose a service</legend>
      {error && <p id="service-note" className="mt-3 font-medium text-bad">{error}</p>}
      <div className="mt-6 border-t border-line">
        {quotes.map((q) => (
          <div key={q.code} className={`border-b border-line ${v.service === q.code ? 'bg-trail-tint' : ''}`}>
            <label className="grid cursor-pointer grid-cols-[24px_1fr_auto] items-center gap-x-4 px-3 py-5 md:px-5">
              <input type="radio" name="service" value={q.code} checked={v.service === q.code} onChange={() => choose(q.code)} aria-invalid={error ? true : undefined} className="size-5 accent-trail" />
              <span><span className="block text-[22px] leading-tight font-medium">{q.name}</span><span className="text-muted">{weekdayDate(q.promise_date)} by {q.promised_time}</span></span>
              <span className="text-[28px] font-light tabular-nums md:text-[34px]">{rupees(q.price.total_paise)}</span>
            </label>
            <details className="group px-3 pb-4 pl-[52px] md:px-5 md:pl-[60px]">
              <summary className="inline-flex items-center gap-1 text-base text-muted hover:text-ink">Price details<ChevronDown size={16} aria-hidden className="group-open:rotate-180" /></summary>
              <dl className="mt-2 max-w-sm text-base">
                {([['First 500 g', q.price.base_paise], ['Extra weight', q.price.weight_paise], ['Distance', q.price.distance_paise]] as const).map(([k, p]) => <div key={k} className="flex justify-between py-0.5"><dt>{k}</dt><dd className="tabular-nums">{rupees(p)}</dd></div>)}
              </dl>
            </details>
          </div>
        ))}
      </div>
    </fieldset>
  )
}

export function Send() {
  const [params, setParams] = useSearchParams()
  const [v, setV] = useState<Form>(() => ({ ...blank, service: params.get('service') ?? '' }))
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({})
  const [far, setFar] = useState(0)
  const key = useRef(crypto.randomUUID())
  const form = useRef<HTMLFormElement>(null)
  const heading = useRef<HTMLDivElement>(null)
  const stations = useQuery({ queryKey: ['stations'], queryFn: api.stations })
  const rules = useQuery({ queryKey: ['rules'], queryFn: api.rules })
  const step = Math.min(far, Math.max(0, Number(params.get('step') ?? 1) - 1))
  const list = (stations.data ?? []).filter((s) => s.kind === 'station')
  const cities = [...new Set(list.map((s) => s.city))]
  const place = (code: string) => { const s = list.find((x) => x.code === code); return s ? `${s.name}, ${s.city}` : '' }

  // Links such as /send?from=GDY&to=OKH fill the route once the stations are known.
  useEffect(() => {
    if (!stations.data) return
    const find = (k: string): Station | undefined => stations.data.find((s) => s.code === params.get(k) && s.kind === 'station')
    const a = find('from'), b = find('to')
    if (a || b) setV((x) => ({ ...x, ...(a && !x.from && { from: a.code, fromCity: a.city }), ...(b && !x.to && { to: b.code, toCity: b.city }) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stations.data])

  const weight_g = Math.round(Number(v.weight) * 1000)
  const quotes = useQuery({ queryKey: ['quote', v.from, v.to, weight_g], queryFn: () => api.quote(v.from, v.to, weight_g), enabled: step >= 1 && Boolean(v.from && v.to && weight_g) })
  const offer = quotes.data?.find((q) => q.code === v.service)

  const move = (n: number) => {
    setFar((f) => Math.max(f, n)); setErrors({})
    const p = new URLSearchParams(params); p.set('step', String(n + 1)); setParams(p)
    requestAnimationFrame(() => { heading.current?.scrollIntoView({ block: 'start' }); heading.current?.focus({ preventScroll: true }) })
  }
  const book = useMutation({
    mutationFn: () => api.book({
      from_station: v.from, to_station: v.to, service: v.service, weight_g, contents: v.contents, agreed: v.agreed, request_key: key.current,
      sender: { name: v.sName, phone: v.sPhone, address: v.sAddress }, receiver: { name: v.rName, phone: v.rPhone, address: v.rAddress },
      note: [v.size && `Size: ${v.size}.`, v.note.trim()].filter(Boolean).join(' '),
    }),
    onError: (e) => {
      if (!(e instanceof ApiError)) return
      const mapped = Object.fromEntries(Object.entries(e.fields).flatMap(([k, m]) => (serverNames[k] ? [[serverNames[k], m]] : []))) as Partial<Record<Key, string>>
      const first = (Object.keys(mapped) as Key[]).map(stepOf).sort()[0]
      if (first !== undefined && first !== step) move(first)
      setErrors(mapped); focusFirstProblem(form.current)
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (book.isPending) return
    const bad = problems(v, step)
    setErrors(bad)
    if (Object.keys(bad).length) return focusFirstProblem(form.current)
    if (step < 3) move(step + 1)
    else book.mutate()
  }
  const set = (k: Key, value: string | boolean, more: Partial<Form> = {}) => { setV((x) => ({ ...x, [k]: value, ...more })); setErrors(({ [k]: _, ...rest }) => rest) }
  const leave = (k: Key) => () => { if (v[k]) setErrors((x) => ({ ...x, [k]: problems(v, step)[k] })) }
  const bind = (k: Exclude<Key, 'agreed'>) => ({ value: v[k], onBlur: leave(k), onChange: (e: { target: { value: string } }) => set(k, e.target.value) })
  const input = (k: Exclude<Key, 'agreed'>, label: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => <Field label={label} error={errors[k]} hint={hint}>{(p) => <input {...p} {...bind(k)} {...more} className="field" />}</Field>
  const area = (cityKey: 'fromCity' | 'toCity', codeKey: 'from' | 'to', title: string) => (
    <fieldset className="grid content-start gap-5">
      <legend className="t-small mb-4">{title}</legend>
      <Field label="City" error={errors[cityKey]}>{(p) => <select {...p} value={v[cityKey]} onBlur={leave(cityKey)} onChange={(e) => { const here = list.filter((s) => s.city === e.target.value); set(cityKey, e.target.value, { [codeKey]: here.length === 1 ? here[0]!.code : '' }) }} className="field"><option value="">{stations.data ? 'Choose a city' : 'Loading cities'}</option>{cities.map((c) => <option key={c}>{c}</option>)}</select>}</Field>
      <Field label="Station area" error={errors[codeKey]}>{(p) => <select {...p} {...bind(codeKey)} disabled={!v[cityKey]} className="field disabled:bg-mist disabled:text-muted"><option value="">{v[cityKey] ? 'Choose a station area' : 'Choose a city first'}</option>{list.filter((s) => s.city === v[cityKey]).map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select>}</Field>
    </fieldset>
  )
  const person = (n: 'sName' | 'rName', ph: 'sPhone' | 'rPhone', a: 'sAddress' | 'rAddress', title: string) => (
    <fieldset className="grid content-start gap-5">
      <legend className="t-small mb-4">{title}</legend>
      {input(n, 'Name', { autoComplete: n === 'sName' ? 'name' : 'off', maxLength: 100 })}
      {input(ph, 'Mobile number', { inputMode: 'tel', autoComplete: n === 'sName' ? 'tel' : 'off', maxLength: 20 }, '10 digits, for the driver and for tracking.')}
      <Field label="Address" error={errors[a]}>{(p) => <textarea {...p} {...bind(a)} rows={3} maxLength={300} autoComplete={n === 'sName' ? 'street-address' : 'off'} className="field py-2.5" />}</Field>
    </fieldset>
  )
  if (book.data) return <><title>Parcel booked | Tadam</title><Done b={book.data} form={v} place={place} /></>
  return (
    <>
      <title>Send a parcel | Tadam</title>
      <PageHero photo="send" title="Send a parcel">Four short steps. You pay when we pick it up.</PageHero>
      <div ref={heading} tabIndex={-1} aria-label={`Step ${step + 1} of 4: ${steps[step]}`} role="group" className="wrap scroll-mt-20 pt-10 outline-none md:pt-14"><Progress step={step} go={move} /></div>
      <form ref={form} onSubmit={submit} noValidate className="wrap max-w-[1000px] pt-12 pb-24">
        {step === 0 && (
          <>
            <h2 className="t-section">Where does it go, and what is it?</h2>
            <div className="mt-7 grid gap-10 md:grid-cols-2">{area('fromCity', 'from', 'From')}{area('toCity', 'to', 'To')}</div>
            <div className="mt-10 grid gap-5 border-t border-line pt-8 md:grid-cols-3">
              {input('weight', 'Weight in kg', { type: 'number', inputMode: 'decimal', min: 0.1, max: 30, step: 0.1 }, 'From 0.1 to 30 kg, with the packing.')}
              <Field label="Size (optional)">{(p) => <select {...p} {...bind('size')} className="field"><option value="">I am not sure</option>{sizes.map((s) => <option key={s}>{s}</option>)}</select>}</Field>
              <Field label="Contents" error={errors.contents}>{(p) => <select {...p} {...bind('contents')} className="field"><option value="">Choose the contents</option>{rules.data?.contents.map((c) => <option key={c}>{c}</option>)}</select>}</Field>
            </div>
            <p className="mt-6 text-muted">Not allowed: batteries alone, liquids over 1 litre, cash and weapons.</p>
            {stations.isError && <div className="mt-6"><Notice>{stations.error.message}</Notice></div>}
          </>
        )}
        {step === 1 && (
          <>
            <p className="mb-6 text-lg">{place(v.from)} to {place(v.to)}, {kilos(weight_g)}</p>
            {quotes.isPending && <div className="skeleton h-72" />}
            {quotes.isError && <Notice>{quotes.error.message}</Notice>}
            {quotes.data && <Services quotes={quotes.data} v={v} error={errors.service} choose={(c) => set('service', c)} />}
          </>
        )}
        {step === 2 && (
          <>
            <h2 className="t-section">Who sends it, and who receives it?</h2>
            <p className="mt-3 text-muted">We use these details only for this parcel.</p>
            <div className="mt-8 grid gap-12 md:grid-cols-2">{person('sName', 'sPhone', 'sAddress', 'Sender')}{person('rName', 'rPhone', 'rAddress', 'Receiver')}</div>
            <div className="mt-10 border-t border-line pt-8">{input('note', 'Note for the driver (optional)', { maxLength: 200, placeholder: 'For example: ring the lower bell' })}</div>
          </>
        )}
        {step === 3 && (
          <>
            <h2 className="t-section">Is everything right?</h2>
            <dl className="mt-6 border-t border-line">
              <Row label="From">{place(v.from)}</Row><Row label="To">{place(v.to)}</Row>
              <Row label="Parcel">{kilos(weight_g)}, {v.contents.toLowerCase()}{v.size && `, ${v.size.toLowerCase()}`}</Row>
              <Row label="Service">{offer ? `${offer.name}: ${weekdayDate(offer.promise_date)} by ${offer.promised_time}` : '…'}</Row>
              <Row label="Sender">{v.sName}, {v.sPhone}<br />{v.sAddress}</Row><Row label="Receiver">{v.rName}, {v.rPhone}<br />{v.rAddress}</Row>
              {v.note && <Row label="Note">{v.note}</Row>}
            </dl>
            <div className="mt-7 flex items-baseline justify-between"><span className="text-xl font-medium">Pay at pickup</span><span className="text-[40px] font-light tabular-nums">{offer ? rupees(offer.price.total_paise) : '…'}</span></div>
            <div className="mt-6 border-t border-line pt-6">
              <label className="flex gap-3"><input type="checkbox" checked={v.agreed} onChange={(e) => set('agreed', e.target.checked)} aria-invalid={errors.agreed ? true : undefined} aria-describedby={errors.agreed ? 'agree-note' : undefined} className="mt-1 size-5 shrink-0 accent-trail" />
                <span>I agree to the <Link to="/terms" target="_blank" className="link">rules</Link>. The parcel has no batteries alone, liquids over 1 litre, cash or weapons.</span></label>
              {errors.agreed && <p id="agree-note" className="mt-2 pl-8 font-medium text-bad">{errors.agreed}</p>}
            </div>
            {book.isError && !Object.keys(errors).length && <div className="mt-6"><Notice>{book.error.message}</Notice></div>}
          </>
        )}
        <div className="mt-10 flex flex-wrap justify-between gap-4">
          {step > 0 ? <button type="button" onClick={() => move(step - 1)} className="btn-quiet min-h-12">Back</button> : <span />}
          <button className="btn min-w-44" disabled={book.isPending}>{step === 0 ? 'See services' : step === 1 ? 'Enter details' : step === 2 ? 'Check booking' : book.isPending ? 'Booking…' : 'Book parcel'}</button>
        </div>
      </form>
    </>
  )
}
