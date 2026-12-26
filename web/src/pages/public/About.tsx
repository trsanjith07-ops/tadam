import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Logo } from '../../components/Logo'
import { PageHero } from '../../components/PageHero'
import { api } from '../../lib/api'

export function About() {
  const c = useQuery({ queryKey: ['company'], queryFn: api.company })
  const s = useQuery({ queryKey: ['stations'], queryFn: api.stations })
  return (
    <>
      <title>About | Tadam</title>
      <PageHero photo="about" title="A parcel company from Chennai">We deliver across India, and we show every step.</PageHero>
      <section className="section"><div className="wrap grid items-center gap-10 lg:grid-cols-12">
        <div className="lg:col-span-6"><h2 className="t-section">What the name means</h2><p className="mt-5 max-w-[56ch] text-lg"><span lang="ta" className="text-[1.3em]">தடம்</span> (tadam) is a Tamil word for the mark that a foot or a wheel leaves on the ground. It also means a path that others can follow.</p><p className="mt-4 max-w-[56ch]">Every scan of a parcel is such a mark. The pink line on this site joins them. It always shows the way of a parcel.</p></div>
        <div className="lg:col-span-5 lg:col-start-8"><Logo className="h-auto w-full max-w-[420px]" /></div>
      </div></section>
      <section className="section bg-mist"><div className="wrap grid gap-10 lg:grid-cols-12"><h2 className="t-section lg:col-span-5">How the network works</h2>
        <div className="max-w-[62ch] space-y-4 lg:col-span-7"><p>We pick up parcels in the evening. At night they reach one of our sort centres: Chennai for the south, Nagpur for the west and the north.</p><p>Early in the morning vans bring them to {c.data ? `${c.data.active_stations} stations` : 'our stations'}{s.data && ` in ${new Set(s.data.filter((x) => x.kind === 'station').map((x) => x.city)).size} cities`}. From there a driver takes each parcel to the door.</p><p>In the evening we compare every delivery scan with the promised time. The result is on the tracking page, also when we were late.</p><Link to="/locations" className="btn-quiet mt-3">See all locations</Link></div></div></section>
      <section className="section"><div className="wrap grid gap-10 lg:grid-cols-12"><h2 className="t-section lg:col-span-5">This is a demo company</h2>
        <div className="max-w-[62ch] space-y-4 lg:col-span-7"><p className="text-lg">Tadam does not exist. Its parcels, staff, customers and figures are made by a program. Nobody will pick up a parcel that you book here, and you cannot pay.</p><p>The website itself is real. The figures come from its own database, and it runs on one computer. It was built with AI help. The people in the photos have nothing to do with Tadam.</p></div></div></section>
    </>
  )
}
