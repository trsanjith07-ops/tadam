import { Link } from 'react-router'
import { Logo } from './Logo'

const columns: [string, [string, string][]][] = [
  ['Send', [['Send a parcel', '/send'], ['Prices', '/prices'], ['Services', '/services'], ['Packing advice', '/services#packing']]],
  ['Track', [['Tracking number', '/track'], ['Booking reference', '/track?by=reference'], ['Proof of delivery', '/track?by=proof']]],
  ['Company', [['About Tadam', '/about'], ['Locations', '/locations'], ['Staff login', '/staff/login']]],
  ['Help and rules', [['Help', '/help'], ['Privacy', '/privacy'], ['Terms', '/terms'], ['Accessibility', '/accessibility']]],
]

export function Footer() {
  return (
    <footer className="on-dark bg-forest text-white no-print">
      <div className="wrap grid gap-12 py-16 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <Logo on="green" className="h-14 w-auto" />
          <p className="mt-5 max-w-[34ch] text-white/85"><span lang="ta" className="mr-2 text-[22px] text-white">தடம்</span>is Tamil for “track” or “trail”.</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4 lg:col-span-8">
          {columns.map(([title, links]) => (
            <div key={title}>
              <h2 className="text-lg font-semibold">{title}</h2>
              <ul className="mt-2">{links.map(([t, to]) => <li key={to}><Link to={to} className="inline-block py-1.5 text-white/85 underline-offset-4 hover:text-white hover:underline">{t}</Link></li>)}</ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t border-white/15"><p className="wrap py-5 text-[15px] text-white/85 max-md:pr-24">Demo company, synthetic data</p></div>
    </footer>
  )
}
