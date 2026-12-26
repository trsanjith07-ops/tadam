import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { PackArt } from '../../components/PackArt'
import { PageHero } from '../../components/PageHero'
import { ServiceArt } from '../../components/art'
import { Notice } from '../../components/ui'
import { api } from '../../lib/api'
import { inDays, kilos, rupees } from '../../lib/format'

const best: Record<string, string> = { SUNRISE: 'Papers, medicine that keeps, spare parts for the morning', DAY: 'Most parcels: clothes, gifts, electronics', SAVER: 'Heavier parcels and anything that can wait' }
const advice = [
  { kind: 'box', title: 'Take a firm box', text: 'It should be a little larger than the contents, with no tears and no soft corners.' },
  { kind: 'fill', title: 'Fill every side', text: 'Put soft material on all six sides. Shake the box: nothing should move.' },
  { kind: 'tape', title: 'Tape the seams', text: 'Use strong tape along the middle and over the edges, at the top and at the bottom.' },
  { kind: 'label', title: 'One label, flat', text: 'Put it on the largest side. Cover or remove every old label and barcode.' },
] as const

export function Services() {
  const q = useQuery({ queryKey: ['services'], queryFn: api.services })
  const rules = useQuery({ queryKey: ['rules'], queryFn: api.rules })
  const s = q.data
  return (
    <>
      <title>Services | Tadam</title>
      <PageHero photo="services" title="Three services, one network">They travel the same way. The difference is when the parcel arrives.</PageHero>
      <section className="section" aria-labelledby="compare">
        <div className="wrap">
          <h2 id="compare" className="t-section">Compare them</h2>
          {q.isError && <div className="mt-6"><Notice>{q.error.message}</Notice></div>}
          {q.isPending && <div className="skeleton mt-8 h-96" />}
          {s && (
            <div className="mt-8 grid gap-12 md:block">
              <table className="hidden w-full table-fixed text-left md:table">
                <thead><tr><td className="w-[20%]" />{s.map((x) => <th key={x.code} id={x.code.toLowerCase()} scope="col" className="scroll-mt-24 pr-8 pb-5 align-bottom font-normal"><ServiceArt code={x.code} className="mb-4 aspect-[16/9] w-full rounded-panel" /><span className="text-[34px]">{x.name}</span></th>)}</tr></thead>
                <tbody className="[&_td]:py-4 [&_td]:pr-8 [&_th]:py-4 [&_th]:font-normal [&_th]:text-muted [&_tr]:border-t [&_tr]:border-line">
                  <tr><th scope="row">Arrives</th>{s.map((x) => <td key={x.code} className="font-medium">{inDays(x.days)} by {x.promised_time}</td>)}</tr>
                  <tr><th scope="row">First 500 g</th>{s.map((x) => <td key={x.code} className="text-[28px] font-light tabular-nums">{rupees(x.base_paise)}</td>)}</tr>
                  <tr><th scope="row">Each 500 g more</th>{s.map((x) => <td key={x.code} className="tabular-nums">{rupees(x.per_500g_paise)}</td>)}</tr>
                  <tr><th scope="row">Heaviest parcel</th>{s.map((x) => <td key={x.code}>{rules.data ? kilos(rules.data.max_weight_g) : '…'}</td>)}</tr>
                  <tr><th scope="row">Good for</th>{s.map((x) => <td key={x.code}>{best[x.code]}</td>)}</tr>
                  <tr><td />{s.map((x) => <td key={x.code}><Link to={`/send?service=${x.code}`} className="link">Send with {x.name}</Link></td>)}</tr>
                </tbody>
              </table>
              {s.map((x) => (
                <article key={x.code} className="md:hidden">
                  <ServiceArt code={x.code} className="aspect-[16/9] w-full rounded-panel" />
                  <h3 id={`${x.code.toLowerCase()}-phone`} className="mt-4 text-[30px]">{x.name}</h3>
                  <dl className="mt-2 [&>div]:flex [&>div]:justify-between [&>div]:gap-6 [&>div]:border-t [&>div]:border-line [&>div]:py-2.5 [&_dd]:text-right [&_dt]:text-muted">
                    <div><dt>Arrives</dt><dd className="font-medium">{inDays(x.days)} by {x.promised_time}</dd></div><div><dt>First 500 g</dt><dd>{rupees(x.base_paise)}</dd></div><div><dt>Each 500 g more</dt><dd>{rupees(x.per_500g_paise)}</dd></div>
                    <div><dt>Heaviest parcel</dt><dd>{rules.data ? kilos(rules.data.max_weight_g) : '…'}</dd></div><div><dt>Good for</dt><dd>{best[x.code]}</dd></div>
                  </dl>
                  <Link to={`/send?service=${x.code}`} className="link mt-2 inline-block">Send with {x.name}</Link>
                </article>
              ))}
            </div>
          )}
          <p className="mt-8 max-w-[68ch] text-muted">The distance between the two stations adds to the price. <Link to="/prices" className="link">See the price for your route</Link></p>
        </div>
      </section>
      <section id="packing" className="section scroll-mt-12 bg-mist" aria-labelledby="pack">
        <div className="wrap">
          <h2 id="pack" className="t-section">Pack it so it survives a drop</h2>
          <ul className="mt-10 grid gap-x-10 gap-y-12 sm:grid-cols-2">
            {advice.map((a) => <li key={a.kind} className="grid items-center gap-6 lg:grid-cols-[220px_1fr]"><PackArt kind={a.kind} /><div><h3 className="t-small">{a.title}</h3><p className="mt-1 text-muted">{a.text}</p></div></li>)}
          </ul>
          <p className="mt-12">Not allowed: batteries alone, liquids over 1 litre, cash and weapons. <Link to="/help/what-you-cannot-send" className="link">What you cannot send</Link></p>
        </div>
      </section>
    </>
  )
}
