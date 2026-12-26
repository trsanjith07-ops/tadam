import { useQueryClient } from '@tanstack/react-query'
import { LayoutDashboard, LogOut, MapPin, Menu, MessageSquare, Package, ScrollText, Settings as Gear, Workflow, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router'
import { Logo } from '../../components/Logo'
import { Notice, OfflineBar } from '../../components/ui'
import { api } from '../../lib/api'
import { longDate } from '../../lib/format'
import { roles, staff, useMe, type Me, type Role } from '../../lib/staff'
import { useQuery } from '@tanstack/react-query'
import { Changes } from './Changes'
import { Dashboard } from './Dashboard'
import { Login } from './Login'
import { Merge } from './Merge'
import { Messages } from './Messages'
import { Parcel } from './Parcel'
import { Parcels } from './Parcels'
import { Pipeline } from './Pipeline'
import { RunPage } from './Run'
import { Settings } from './Settings'
import { Station, Stations } from './Stations'
import { Step } from './Step'

const items: { to: string; label: string; icon: typeof Menu; only?: Role[] }[] = [
  { to: '/staff', label: 'Dashboard', icon: LayoutDashboard }, { to: '/staff/parcels', label: 'Parcels', icon: Package }, { to: '/staff/stations', label: 'Stations', icon: MapPin },
  { to: '/staff/pipeline', label: 'Pipeline', icon: Workflow }, { to: '/staff/changes', label: 'Changes', icon: ScrollText },
  { to: '/staff/messages', label: 'Messages', icon: MessageSquare, only: ['operations', 'admin'] }, { to: '/staff/settings', label: 'Settings', icon: Gear, only: ['operations', 'admin'] },
]

function Side({ me }: { me: Me }) {
  const company = useQuery({ queryKey: ['company'], queryFn: api.company })
  const client = useQueryClient()
  const go = useNavigate()
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => setOpen(false), [pathname])
  const logOut = async () => { await staff('POST', '/logout').catch(() => null); client.clear(); go('/staff/login', { replace: true }) }
  return (
    <header className="on-dark bg-forest text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-56 lg:shrink-0 lg:flex-col lg:overflow-y-auto">
      <div className="flex items-center justify-between px-4 py-3 lg:block lg:px-5 lg:pt-6 lg:pb-4">
        <Link to="/staff" aria-label="Tadam staff, dashboard"><Logo on="green" className="h-8 w-auto" /></Link>
        <button type="button" className="grid size-11 place-items-center lg:hidden" aria-expanded={open} aria-controls="staff-menu" onClick={() => setOpen(!open)}>{open ? <X aria-hidden /> : <Menu aria-hidden />}<span className="sr-only">Menu</span></button>
      </div>
      <div id="staff-menu" className={`${open ? 'flex' : 'hidden'} flex-1 flex-col lg:flex`}>
        <nav aria-label="Staff"><ul>
          {items.filter((i) => !i.only || i.only.includes(me.role)).map((i) => <li key={i.to}><NavLink end={i.to === '/staff'} to={i.to} className="flex min-h-11 items-center gap-3 border-l-4 border-transparent px-4 text-white/85 hover:bg-white/8 hover:text-white aria-[current=page]:border-trail-light aria-[current=page]:bg-white/10 aria-[current=page]:font-semibold aria-[current=page]:text-white"><i.icon size={18} aria-hidden />{i.label}</NavLink></li>)}
        </ul></nav>
        <div className="mt-auto space-y-3 px-5 py-5 text-sm leading-snug">
          <p>Company date<br /><strong className="text-base font-medium">{company.data ? longDate(company.data.business_date) : '…'}</strong>{me.role !== 'engineer' && <><br /><Link to="/staff/settings#day" className="text-trail-light underline underline-offset-4">Close the day</Link></>}</p>
          <p className="border-t border-white/20 pt-3">{me.name}<br /><span className="text-white/75">{roles[me.role]}</span></p>
          <div className="flex flex-wrap gap-x-5"><button type="button" onClick={logOut} className="inline-flex min-h-8 items-center gap-1.5 underline-offset-4 hover:underline"><LogOut size={15} aria-hidden />Log out</button><Link to="/" className="inline-flex min-h-8 items-center underline-offset-4 hover:underline">Public site</Link></div>
        </div>
      </div>
    </header>
  )
}

function NoAccess() { return <><h1 className="text-[32px] font-light">You cannot open this page</h1><p className="mt-2">Your role does not include it. An admin can change your role.</p><Link to="/staff" className="btn-quiet mt-5">Go to the dashboard</Link></> }

function Inside() {
  const me = useMe()
  const client = useQueryClient()
  const at = useLocation()
  const main = useRef<HTMLElement>(null)
  useEffect(() => { const out = () => client.setQueryData(['me'], null); addEventListener('tadam-logged-out', out); return () => removeEventListener('tadam-logged-out', out) }, [client])
  useEffect(() => { if (!at.hash) scrollTo(0, 0) }, [at.pathname, at.hash])
  if (me.isPending) return <div className="min-h-dvh bg-mist" aria-busy="true" />
  if (me.isError) return <div className="grid min-h-dvh place-items-center bg-mist p-6"><Notice>{me.error.message}</Notice></div>
  if (!me.data) return <Navigate to="/staff/login" replace state={{ from: at.pathname + at.search }} />
  const u = me.data, office = u.role !== 'engineer'
  return (
    <div className="staff min-h-dvh bg-mist lg:flex">
      <a href="#content" className="sr-only z-50 bg-white px-4 py-3 font-semibold text-trail focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <Side me={u} />
      <div className="min-w-0 flex-1"><OfflineBar />
        <main ref={main} id="content" tabIndex={-1} className="mx-auto max-w-[1240px] px-4 py-7 outline-none md:px-8">
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="parcels" element={<Parcels />} /><Route path="parcels/:no" element={<Parcel me={u} />} />
            <Route path="stations" element={<Stations me={u} />} /><Route path="stations/merge" element={office ? <Merge /> : <NoAccess />} /><Route path="stations/:code" element={<Station me={u} />} />
            <Route path="pipeline" element={<Pipeline me={u} />} /><Route path="pipeline/runs/:id" element={<RunPage />} /><Route path="pipeline/steps/:step" element={<Step me={u} />} />
            <Route path="changes" element={<Changes />} />
            <Route path="messages" element={office ? <Messages /> : <NoAccess />} /><Route path="settings" element={office ? <Settings me={u} /> : <NoAccess />} />
            <Route path="*" element={<><h1 className="text-[32px] font-light">This page does not exist</h1><Link to="/staff" className="btn-quiet mt-5">Go to the dashboard</Link></>} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

export function StaffApp() {
  return <><meta name="robots" content="noindex, nofollow" /><Routes><Route path="login" element={<Login />} /><Route path="*" element={<Inside />} /></Routes></>
}
