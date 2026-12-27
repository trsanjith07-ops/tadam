import { useQuery } from '@tanstack/react-query'
import { ChevronDown, CircleHelp, Menu, Search, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { api } from '../lib/api'
import { longDate, readNumbers } from '../lib/format'
import { openHelp } from './HelpPanel'
import { Logo } from './Logo'

type MenuItem = { name: string; intro: string; links: [string, string, string][] }
export const menus: MenuItem[] = [
  { name: 'Send', intro: 'Book in four steps and pay when we pick up the parcel.', links: [
    ['Send a parcel', '/send', 'Route, service, details, done'], ['See prices', '/prices', 'By route and weight'],
    ['Packing advice', '/services#packing', 'What keeps things safe'], ['What you cannot send', '/help/what-you-cannot-send', 'A short list']] },
  { name: 'Track', intro: 'Every scan, with the place and the time.', links: [
    ['Tracking number', '/track', 'Up to 10 at once'], ['Booking reference', '/track?by=reference', 'If you sent the parcel'],
    ['Proof of delivery', '/track?by=proof', 'Time, station and initials'], ['What the scans mean', '/help/what-the-scans-mean', 'From pickup to the door']] },
  { name: 'Services', intro: 'Three services. The difference is when the parcel arrives.', links: [
    ['Sunrise', '/services#sunrise', 'Next day, in the morning'], ['Day', '/services#day', 'Next day, in the afternoon'],
    ['Saver', '/services#saver', 'In three days'], ['Compare all three', '/services', 'Times, prices and limits']] },
  { name: 'Company', intro: 'A parcel company in Chennai that delivers across India.', links: [
    ['About Tadam', '/about', 'The name and the network'], ['Locations', '/locations', 'Stations and opening hours'],
    ['Help', '/help', 'Answers and contact'], ['Accessibility', '/accessibility', 'How this site works for everyone']] },
]

function MiniTrack({ onDone, id, autoFocus }: { onDone?: () => void; id: string; autoFocus?: boolean }) {
  const go = useNavigate()
  const [value, setValue] = useState('')
  const send = (e: FormEvent) => {
    e.preventDefault()
    const n = readNumbers(value)
    go(n.length === 1 ? `/track/${encodeURIComponent(n[0]!)}` : '/track')
    setValue(''); onDone?.()
  }
  return (
    <form onSubmit={send} role="search" className="flex">
      <label htmlFor={id} className="sr-only">Tracking number</label>
      <input id={id} value={value} onChange={(e) => setValue(e.target.value)} autoFocus={autoFocus} placeholder="Tracking number" autoComplete="off" spellCheck={false} maxLength={40}
        className="h-11 w-full min-w-0 rounded-l-field border border-r-0 border-white/45 bg-transparent px-3 text-base text-white placeholder:text-white/75 lg:w-[168px]" />
      <button aria-label="Track" className="grid h-11 w-11 shrink-0 place-items-center rounded-r-field border border-white/45 text-white transition-colors duration-[120ms] hover:bg-white/10"><Search size={18} aria-hidden /></button>
    </form>
  )
}

export function Header() {
  const company = useQuery({ queryKey: ['company'], queryFn: api.company })
  const [open, setOpen] = useState<string | null>(null)
  const [small, setSmall] = useState(false)
  const [mini, setMini] = useState(false)
  const pinned = useRef(false)
  const bar = useRef<HTMLDivElement>(null)
  const phone = useRef<HTMLDialogElement>(null)
  const place = useLocation()

  useEffect(() => { setOpen(null); setMini(false); phone.current?.close() }, [place])
  useEffect(() => {
    const f = () => setSmall(scrollY > 48)
    f(); addEventListener('scroll', f, { passive: true })
    return () => removeEventListener('scroll', f)
  }, [])
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { bar.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus(); setOpen(null) } }
    const away = (e: Event) => { if (!bar.current?.contains(e.target as Node)) setOpen(null) }
    document.addEventListener('keydown', key); document.addEventListener('pointerdown', away); document.addEventListener('focusin', away)
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', away); document.removeEventListener('focusin', away) }
  }, [open])

  const menu = menus.find((m) => m.name === open)
  const hover = (name: string) => (e: React.PointerEvent) => { if (e.pointerType === 'mouse') { pinned.current = false; setOpen(name) } }
  const click = (name: string) => () => {
    if (open === name && pinned.current) setOpen(null)
    else { pinned.current = true; setOpen(name) }
  }
  return (
    <header className="on-dark pointer-events-none sticky -top-9 z-30 h-[100px] text-white lg:h-28 no-print">
      <div className="pointer-events-auto h-9 bg-forest-deep text-[15px]">
        <div className="wrap flex h-full items-center justify-between gap-4">
          <p className="truncate text-white/85">Chennai · company date {company.data ? longDate(company.data.business_date) : '…'}</p>
          <nav aria-label="Quick links" className="hidden gap-6 md:flex">
            {[['Help', '/help'], ['Locations', '/locations'], ['Staff login', '/staff/login']].map(([t, to]) => <Link key={to} to={to!} className="hover:underline underline-offset-4">{t}</Link>)}
          </nav>
        </div>
      </div>
      <div ref={bar} onPointerLeave={() => { if (!pinned.current) setOpen(null) }} className="pointer-events-auto relative bg-forest">
        <div className={`wrap flex items-center gap-8 ${small ? 'h-[60px]' : 'h-16 lg:h-[76px]'}`}>
          <Link to="/" aria-label="Tadam, home" className="shrink-0"><Logo on="green" className="h-9 w-auto lg:h-10" /></Link>
          <nav aria-label="Main" className="hidden h-full lg:flex">
            {menus.map((m) => (
              <button key={m.name} type="button" aria-expanded={open === m.name} aria-controls="mega" onPointerEnter={hover(m.name)} onClick={click(m.name)}
                className="relative flex h-full items-center gap-1.5 px-4 text-lg after:absolute after:inset-x-4 after:bottom-0 after:h-[3px] aria-expanded:after:bg-trail-light">
                {m.name}<ChevronDown size={16} aria-hidden className={`transition-transform duration-[120ms] ${open === m.name ? 'rotate-180' : ''}`} />
              </button>
            ))}
          </nav>
          <div className="ml-auto hidden items-center gap-4 lg:flex">
            <MiniTrack id="header-track" />
            <Link to="/send" className="btn min-h-11 px-5">Send a parcel</Link>
          </div>
          <div className="-mr-2 ml-auto flex lg:hidden">
            <button type="button" aria-label="Help" onClick={() => openHelp()} className="grid size-12 place-items-center md:hidden"><CircleHelp aria-hidden /></button>
            <button type="button" aria-label="Track a parcel" aria-expanded={mini} onClick={() => setMini(!mini)} className="grid size-12 place-items-center"><Search aria-hidden /></button>
            <button type="button" aria-label="Open menu" onClick={() => phone.current?.showModal()} className="grid size-12 place-items-center"><Menu aria-hidden /></button>
          </div>
        </div>
        {mini && <div className="wrap menu-in pb-4 lg:hidden"><MiniTrack id="phone-track" autoFocus /></div>}
        {menu && (
          <div id="mega" className="menu-in absolute inset-x-0 top-full border-t border-white/10 bg-forest-deep max-lg:hidden">
            <div key={menu.name} className="wrap grid grid-cols-12 gap-6 py-12">
              <p className="col-span-4 max-w-[17ch] text-[28px] leading-[1.25] font-light">{menu.intro}</p>
              <ul className="col-span-8 grid grid-cols-2 gap-x-10">
                {menu.links.map(([t, to, note]) => (
                  <li key={to} className="border-t border-white/15"><Link to={to} className="group block py-4"><span className="text-xl font-medium underline-offset-4 group-hover:text-trail-light group-hover:underline">{t}</span><span className="block text-base text-white/75">{note}</span></Link></li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
      <dialog ref={phone} aria-label="Menu" className="on-dark pointer-events-auto m-0 h-dvh w-screen overflow-y-auto bg-forest-deep text-white">
        <div className="wrap flex h-16 items-center justify-between bg-forest"><Logo on="green" className="h-9 w-auto" />
          <button type="button" aria-label="Close menu" onClick={() => phone.current?.close()} className="-mr-2 grid size-12 place-items-center"><X aria-hidden /></button></div>
        <nav aria-label="Phone menu" className="wrap pb-10">
          {menus.map((m) => (
            <details key={m.name} name="phone-menu" className="group border-b border-white/15">
              <summary className="flex items-center justify-between py-4 text-2xl font-light">{m.name}<ChevronDown aria-hidden size={20} className="group-open:rotate-180" /></summary>
              <ul className="pb-4">{m.links.map(([t, to]) => <li key={to}><Link to={to} className="block py-2.5 text-lg">{t}</Link></li>)}</ul>
            </details>
          ))}
          <Link to="/staff/login" className="block py-4 text-lg">Staff login</Link>
          <button type="button" onClick={() => { phone.current?.close(); openHelp() }} className="block py-2 text-lg">Get help</button>
          <Link to="/send" className="btn mt-6 w-full">Send a parcel</Link>
        </nav>
      </dialog>
    </header>
  )
}
