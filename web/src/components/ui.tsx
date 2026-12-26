import { useId, useRef, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import type { Station } from '../lib/types'

export type Tab<K extends string> = { key: K; label: string }

/** Tabs with arrow keys. The active tab has a pink line under it. */
export function Tabs<K extends string>({ tabs, active, onChange, label, children }: { tabs: Tab<K>[]; active: K; onChange: (k: K) => void; label: string; children: ReactNode }) {
  const id = useId()
  const list = useRef<HTMLDivElement>(null)
  const move = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = (tabs.findIndex((t) => t.key === active) + step + tabs.length) % tabs.length
    onChange(tabs[next]!.key)
    ;(list.current?.children[next] as HTMLElement).focus()
  }
  return (
    <>
      <div ref={list} role="tablist" aria-label={label} onKeyDown={move} className="flex gap-6 border-b border-line md:gap-10">
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" id={`${id}-${t.key}`} aria-controls={`${id}-panel`} aria-selected={t.key === active} tabIndex={t.key === active ? 0 : -1} onClick={() => onChange(t.key)}
            className="relative min-h-14 py-3 text-left leading-tight text-muted transition-colors duration-[120ms] hover:text-ink aria-selected:font-semibold aria-selected:text-ink md:text-lg">
            {t.label}
            {t.key === active && <span className="absolute inset-x-0 -bottom-px h-[3px] bg-trail" />}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${active}`}>{children}</div>
    </>
  )
}

export function Field({ label, error, hint, children, className }: { label: string; error?: string; hint?: string; className?: string; children: (p: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId()
  const note = error ?? hint
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-base font-medium">{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} className={`mt-1.5 text-[15px] leading-snug ${error ? 'font-medium text-bad' : 'text-muted'}`}>{note}</p>}
    </div>
  )
}

export function StationOptions({ stations }: { stations: Station[] | undefined }) {
  const cities = [...new Set((stations ?? []).filter((s) => s.kind === 'station').map((s) => s.city))]
  return (
    <>
      <option value="">{stations ? 'Choose a station' : 'Loading stations'}</option>
      {cities.map((c) => (
        <optgroup key={c} label={c}>{stations!.filter((s) => s.city === c && s.kind === 'station').map((s) => <option key={s.code} value={s.code}>{s.name}, {c}</option>)}</optgroup>
      ))}
    </>
  )
}

export function Notice({ tone = 'bad', children }: { tone?: 'bad' | 'late' | 'ok'; children: ReactNode }) {
  const look = { bad: 'bg-bad-tint text-bad', late: 'bg-late-tint text-late', ok: 'bg-ok-tint text-ok' }[tone]
  return <div role={tone === 'ok' ? 'status' : 'alert'} className={`rounded-field px-4 py-3 font-medium ${look}`}>{children}</div>
}

/** Moves the focus to the first field with a problem, after React has drawn the messages. */
export const focusFirstProblem = (form: HTMLElement | null) => requestAnimationFrame(() => form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())

const watch = (f: () => void) => { addEventListener('online', f); addEventListener('offline', f); return () => { removeEventListener('online', f); removeEventListener('offline', f) } }
export function OfflineBar() {
  const online = useSyncExternalStore(watch, () => navigator.onLine)
  return online ? null : <p role="status" className="bg-late-tint px-4 py-2 text-center text-base font-medium text-late">You are offline. What you see may be out of date.</p>
}
