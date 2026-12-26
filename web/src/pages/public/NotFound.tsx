import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Field } from '../../components/ui'
import { readNumbers } from '../../lib/format'

export function NotFound() {
  const go = useNavigate()
  const [n, setN] = useState('')
  const track = (e: FormEvent) => { e.preventDefault(); const x = readNumbers(n)[0]; go(x ? `/track/${encodeURIComponent(x)}` : '/track') }
  return (
    <section className="section overflow-hidden">
      <title>Page not found | Tadam</title>
      <div className="wrap">
        <svg viewBox="0 0 1200 170" className="h-auto w-full" aria-hidden="true">
          <path d="M-200 60H620Q660 60 660 96Q660 132 700 132H842" fill="none" stroke="var(--color-trail)" strokeWidth="5" /><circle cx="852" cy="132" r="11" fill="var(--color-trail)" />
          <path d="M1010 40h70v64h-70zM1000 40l45-28 45 28" fill="none" stroke="var(--color-muted)" strokeWidth="4" strokeLinejoin="round" /><path d="M1035 104V72h20v32" fill="none" stroke="var(--color-muted)" strokeWidth="4" />
        </svg>
        <h1 className="t-page mt-8">This trail ends in the wrong place</h1>
        <p className="mt-4 max-w-[52ch]">There is no page at this address. If you are looking for a parcel, enter its tracking number. Or go back to the <Link to="/" className="link">home page</Link>.</p>
        <form onSubmit={track} className="mt-8 flex max-w-xl flex-col gap-4 md:flex-row md:items-end">
          <Field label="Tracking number" className="flex-1">{(p) => <input {...p} value={n} onChange={(e) => setN(e.target.value)} placeholder="TDM000000000" autoComplete="off" className="field font-mono" />}</Field>
          <button className="btn">Track</button>
        </form>
      </div>
    </section>
  )
}
