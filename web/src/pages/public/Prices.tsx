import { useMutation, useQuery } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { PageTitle } from '../../components/PageHero'
import { Field, focusFirstProblem, Notice, StationOptions } from '../../components/ui'
import { api, ApiError } from '../../lib/api'
import { rupees, weekdayDate } from '../../lib/format'

export function Prices() {
  const [v, setV] = useState({ from: '', to: '', weight: '1' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const form = useRef<HTMLFormElement>(null)
  const stations = useQuery({ queryKey: ['stations'], queryFn: api.stations })
  const services = useQuery({ queryKey: ['services'], queryFn: api.services })
  const rules = useQuery({ queryKey: ['rules'], queryFn: api.rules })
  const quote = useMutation({ mutationFn: () => api.quote(v.from, v.to, Math.round(Number(v.weight) * 1000)), onError: (e) => { if (e instanceof ApiError) setErrors({ from: e.fields.from_station ?? '', to: e.fields.to_station ?? '', weight: e.fields.weight_g ? 'Enter a weight from 0.1 to 30 kg.' : '' }) } })
  const problems = () => ({
    from: v.from ? '' : 'Choose where the parcel starts.', to: !v.to ? 'Choose where the parcel goes.' : v.to === v.from ? 'Choose a different station from the one you send from.' : '',
    weight: Number(v.weight) >= 0.1 && Number(v.weight) <= 30 ? '' : 'Enter a weight from 0.1 to 30 kg.',
  })
  const submit = (e: FormEvent) => { e.preventDefault(); const bad = problems(); setErrors(bad); if (Object.values(bad).some(Boolean)) focusFirstProblem(form.current); else quote.mutate() }
  const bind = (k: keyof typeof v) => ({ value: v[k], onBlur: () => { if (v[k]) setErrors((x) => ({ ...x, [k]: problems()[k] })) }, onChange: (e: { target: { value: string } }) => { setV({ ...v, [k]: e.target.value }); setErrors((x) => ({ ...x, [k]: '' })); quote.reset() } })
  return (
    <>
      <title>Prices | Tadam</title>
      <PageTitle title="What does it cost?">Choose the route and the weight. The price you see is the price you pay at pickup.</PageTitle>
      <div className="wrap pt-10 pb-4">
        <form ref={form} onSubmit={submit} noValidate className="flex flex-col gap-5 md:flex-row md:items-start">
          <Field label="From" error={errors.from} className="flex-1">{(p) => <select {...p} {...bind('from')} className="field"><StationOptions stations={stations.data} /></select>}</Field>
          <Field label="To" error={errors.to} className="flex-1">{(p) => <select {...p} {...bind('to')} className="field"><StationOptions stations={stations.data} /></select>}</Field>
          <Field label="Weight in kg" error={errors.weight} className="md:w-40">{(p) => <input {...p} {...bind('weight')} type="number" inputMode="decimal" min="0.1" max="30" step="0.1" className="field" />}</Field>
          <button className="btn md:mt-[31px]" disabled={quote.isPending}>See prices</button>
        </form>
        {(stations.isError || (quote.isError && !Object.values(errors).some(Boolean))) && <div className="mt-6"><Notice>{(stations.error ?? quote.error)!.message}</Notice></div>}
        <div aria-live="polite">
          {quote.data && (
            <table className="mt-12 w-full text-left max-md:[&_.wide]:hidden">
              <caption className="sr-only">Prices for this route</caption>
              <thead className="border-b border-line text-base text-muted [&_th]:pb-3 [&_th]:font-normal"><tr><th scope="col">Service</th><th scope="col" className="wide">First 500 g</th><th scope="col" className="wide">Extra weight</th><th scope="col" className="wide">Distance</th><th scope="col" className="text-right">Price</th><th className="wide" /></tr></thead>
              <tbody className="[&_td]:py-5 [&_th]:py-5 [&_tr]:border-b [&_tr]:border-line">
                {quote.data.map((q) => (
                  <tr key={q.code}><th scope="row" className="font-normal"><span className="block text-2xl leading-tight font-medium">{q.name}</span><span className="text-base text-muted">{weekdayDate(q.promise_date)} by {q.promised_time}</span></th>
                    <td className="wide tabular-nums">{rupees(q.price.base_paise)}</td><td className="wide tabular-nums">{rupees(q.price.weight_paise)}</td><td className="wide tabular-nums">{rupees(q.price.distance_paise)}</td>
                    <td className="text-right text-[32px] font-light tabular-nums md:text-[40px]">{rupees(q.price.total_paise)}</td><td className="wide w-44 text-right"><Link to={`/send?from=${v.from}&to=${v.to}&service=${q.code}`} className="link">Send with {q.name}</Link></td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      <section className="section" aria-labelledby="how">
        <div className="wrap"><div className="grid gap-8 border-t border-line pt-14 lg:grid-cols-12">
          <h2 id="how" className="t-section lg:col-span-4">How the price is built</h2>
          <div className="lg:col-span-8">
            <p className="max-w-[62ch] text-lg">Three parts, added together: the service, the weight and the distance.</p>
            {services.data && rules.data && (
              <dl className="mt-8 border-t border-line [&>div]:grid [&>div]:gap-x-6 [&>div]:border-b [&>div]:border-line [&>div]:py-5 md:[&>div]:grid-cols-[160px_1fr] [&_dt]:text-xl [&_dt]:font-medium">
                <div><dt>Service</dt><dd>The first 500 g: {services.data.map((s) => `${s.name} ${rupees(s.base_paise)}`).join(', ')}.</dd></div>
                <div><dt>Weight</dt><dd>Each further 500 g, also when it is only partly used: {services.data.map((s) => `${s.name} ${rupees(s.per_500g_paise)}`).join(', ')}.</dd></div>
                <div><dt>Distance</dt><dd>{rupees(rules.data.same_city_paise)} in the same city, {rupees(rules.data.same_region_paise)} in the same region, {rupees(rules.data.other_region_paise)} to another region. Our regions are South, West and North.</dd></div>
              </dl>
            )}
          </div>
        </div></div>
      </section>
    </>
  )
}
