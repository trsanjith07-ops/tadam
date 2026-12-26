import { useMutation, useQuery } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { api, ApiError } from '../lib/api'
import { readNumbers, rupees, weekdayDate } from '../lib/format'
import { Field, focusFirstProblem, Notice, StationOptions, Tabs } from './ui'

const tabs = [{ key: 'track', label: 'Track' }, { key: 'price', label: 'Price' }, { key: 'send', label: 'Send' }] as const
type Key = (typeof tabs)[number]['key']

export function TrackBox() {
  const [tab, setTab] = useState<Key>('track')
  const [v, setV] = useState({ number: '', from: '', to: '', weight: '1' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const form = useRef<HTMLFormElement>(null)
  const go = useNavigate()
  const stations = useQuery({ queryKey: ['stations'], queryFn: api.stations })
  const quote = useMutation({
    mutationFn: () => api.quote(v.from, v.to, Math.round(Number(v.weight) * 1000)),
    onError: (e) => { if (e instanceof ApiError) { setErrors({ from: e.fields.from_station ?? '', to: e.fields.to_station ?? '', weight: e.fields.weight_g ? 'Enter a weight from 0.1 to 30 kg.' : '' }); focusFirstProblem(form.current) } },
  })
  const problems = () => {
    const e: Record<string, string> = {}
    if (tab === 'track') { if (!readNumbers(v.number).length) e.number = 'Enter the number on your receipt or label. It starts with TDM.' }
    else {
      if (!v.from) e.from = 'Choose where the parcel starts.'
      if (!v.to) e.to = 'Choose where the parcel goes.'
      else if (v.to === v.from) e.to = 'Choose a different station from the one you send from.'
      if (tab === 'price' && !(Number(v.weight) >= 0.1 && Number(v.weight) <= 30)) e.weight = 'Enter a weight from 0.1 to 30 kg.'
    }
    return e
  }
  const leave = (k: string) => () => setErrors((e) => (e[k] || v[k as keyof typeof v] ? { ...e, [k]: problems()[k] ?? '' } : e))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const bad = problems()
    setErrors(bad)
    if (Object.keys(bad).length) return focusFirstProblem(form.current)
    if (tab === 'track') { const n = readNumbers(v.number); go(n.length === 1 ? `/track/${encodeURIComponent(n[0]!)}` : `/track?numbers=${n.slice(0, 10).map(encodeURIComponent).join(',')}`) }
    else if (tab === 'price') quote.mutate()
    else go(`/send?from=${v.from}&to=${v.to}`)
  }
  // A message goes away while typing. On leaving the field it would move the button away under the pointer.
  const bind = (k: keyof typeof v) => ({ value: v[k], onBlur: leave(k), onChange: (e: { target: { value: string } }) => { setV({ ...v, [k]: e.target.value }); setErrors((x) => ({ ...x, [k]: '' })); if (k !== 'number') quote.reset() } })
  const route = (
    <>
      <Field label="From" error={errors.from} className="flex-1">{(p) => <select {...p} {...bind('from')} className="field"><StationOptions stations={stations.data} /></select>}</Field>
      <Field label="To" error={errors.to} className="flex-1">{(p) => <select {...p} {...bind('to')} className="field"><StationOptions stations={stations.data} /></select>}</Field>
    </>
  )
  return (
    <div data-trail="start" className="relative rounded-panel border border-line bg-white px-5 pt-1 pb-6 md:px-10 md:pb-9">
      <Tabs tabs={[...tabs]} active={tab} label="Track, price or send" onChange={(k) => { setTab(k); setErrors({}) }}>
        <form ref={form} onSubmit={submit} noValidate className="flex flex-col gap-5 pt-6 md:flex-row md:items-start">
          {tab === 'track' && <Field label="Tracking number" error={errors.number} className="flex-1">{(p) => <input {...p} {...bind('number')} placeholder="TDM000000000" autoComplete="off" spellCheck={false} className="field font-mono" />}</Field>}
          {tab !== 'track' && route}
          {tab === 'price' && <Field label="Weight in kg" error={errors.weight} className="md:w-36">{(p) => <input {...p} {...bind('weight')} type="number" inputMode="decimal" min="0.1" max="30" step="0.1" className="field" />}</Field>}
          <button className="btn md:mt-[31px] md:min-w-44" disabled={quote.isPending}>{{ track: 'Track', price: 'See prices', send: 'Start booking' }[tab]}</button>
        </form>
        {tab !== 'track' && stations.isError && <div className="mt-5"><Notice>{stations.error.message}</Notice></div>}
        {tab === 'price' && quote.isError && !Object.values(errors).some(Boolean) && <div className="mt-5"><Notice>{quote.error.message}</Notice></div>}
        {tab === 'price' && quote.data && (
          <ul aria-live="polite" className="mt-7 grid border-t border-line md:grid-cols-3">
            {quote.data.map((q) => (
              <li key={q.code} className="flex items-center justify-between gap-4 py-4 max-md:border-b max-md:border-line md:block md:border-l md:border-line md:px-6 md:first:border-l-0 md:first:pl-0">
                <div><h3 className="text-xl font-medium">{q.name}</h3><p className="leading-snug text-muted">{weekdayDate(q.promise_date)} by {q.promised_time}</p></div>
                <p className="text-[28px] font-light tabular-nums md:mt-2">{rupees(q.price.total_paise)}</p>
              </li>
            ))}
          </ul>
        )}
      </Tabs>
    </div>
  )
}
