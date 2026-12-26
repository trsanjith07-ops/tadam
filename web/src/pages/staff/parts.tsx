import type { UseQueryResult } from '@tanstack/react-query'
import { useEffect, useRef, type ReactNode } from 'react'
import { Notice } from '../../components/ui'
import type { DiffLine, RunStep } from '../../lib/staff'
import { stepName } from '../../lib/staff'
import { Link } from 'react-router'

export function Head({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return <><title>{`${title} | Tadam staff`}</title><div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-[32px] leading-tight font-light">{title}</h1>{note && <p className="mt-1 max-w-[70ch] text-muted">{note}</p>}</div>{children}</div></>
}
export function Box({ title, children, className = '', aside }: { title?: string; children: ReactNode; className?: string; aside?: ReactNode }) {
  return <section className={`min-w-0 rounded-panel border border-line bg-white p-4 md:p-6 ${className}`}>{title && <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-[19px] font-medium">{title}</h2>{aside}</div>}{children}</section>
}
const looks: Record<string, string> = {
  ok: 'bg-ok-tint text-ok', late: 'bg-late-tint text-late', bad: 'bg-bad-tint text-bad', quiet: 'bg-[#e6ebe8] text-ink',
}
const words: Record<string, [string, string]> = {
  'on time': ['ok', 'On time'], late: ['late', 'Late'], success: ['ok', 'Finished'], failed: ['bad', 'Failed'], running: ['quiet', 'Running'], queued: ['quiet', 'Waiting'], waiting: ['quiet', 'Waiting'], skipped: ['quiet', 'Skipped'],
  booked: ['quiet', 'Booked'], in_transit: ['quiet', 'On its way'], out_for_delivery: ['quiet', 'Out for delivery'], delivered: ['quiet', 'Delivered'], cancelled: ['quiet', 'Cancelled'],
}
export function Tag({ is }: { is: string }) {
  const [look, word] = words[is] ?? ['quiet', is]
  return <span className={`inline-block rounded-field px-2 py-0.5 text-sm font-medium whitespace-nowrap ${looks[look]}`}>{word}</span>
}
/** Shows the shape of the content while it loads, or what went wrong. */
export function Wait<T>({ q, children, tall = 'h-64' }: { q: UseQueryResult<T>; children: (d: T) => ReactNode; tall?: string }) {
  if (q.data !== undefined) return <>{children(q.data)}</>
  if (q.isError) return <div className="grid justify-items-start gap-4"><Notice>{q.error.message}</Notice><button type="button" onClick={() => q.refetch()} className="btn-quiet">Try again</button></div>
  return <div className={`skeleton ${tall}`} aria-busy="true"><span className="sr-only">Loading</span></div>
}
/** Tables may be wider than a phone. They scroll inside their own frame, which can be reached with the keyboard. */
export function Scroll({ label, children }: { label: string; children: ReactNode }) {
  return <div className="table-scroll" tabIndex={0} role="region" aria-label={label}>{children}</div>
}
export function Pages({ page, pages, go }: { page: number; pages: number; go: (p: number) => void }) {
  if (pages < 2) return null
  return <nav aria-label="Pages" className="mt-4 flex items-center gap-4"><button type="button" className="btn-quiet disabled:opacity-50" disabled={page <= 1} onClick={() => go(page - 1)}>Previous</button><span>Page {page} of {pages}</span><button type="button" className="btn-quiet disabled:opacity-50" disabled={page >= pages} onClick={() => go(page + 1)}>Next</button></nav>
}

/** Every important action passes through here. The text says exactly what will change. */
export function Confirm({ title, action, busy, error, onConfirm, onClose, wide, children }: { title: string; action: string; busy: boolean; error?: string; onConfirm: () => void; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = box.current; d?.showModal(); return () => d?.close() }, [])
  return (
    <dialog ref={box} onCancel={(e) => { e.preventDefault(); onClose() }} aria-labelledby="confirm-title" className={`m-auto max-h-[90dvh] w-[calc(100vw-32px)] overflow-y-auto rounded-panel bg-white p-6 backdrop:bg-forest-deep/50 ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
      <form onSubmit={(e) => { e.preventDefault(); if (!busy) onConfirm() }} noValidate>
        <h2 id="confirm-title" className="text-[22px] leading-tight font-medium">{title}</h2>
        <div className="mt-3 space-y-3">{children}</div>
        {error && <div className="mt-4"><Notice>{error}</Notice></div>}
        <div className="mt-6 flex flex-wrap gap-3"><button className="btn" disabled={busy}>{busy ? 'Working…' : action}</button><button type="button" className="btn-quiet" onClick={onClose}>Cancel</button></div>
      </form>
    </dialog>
  )
}

/** The five steps on the trail. The line is pink as far as the run has come. */
export function Steps({ steps, tall, children }: { steps: Pick<RunStep, 'step' | 'status'>[]; tall?: boolean; children?: (i: number) => ReactNode }) {
  return (
    <ol className={`grid ${tall ? '' : 'lg:grid-cols-5'}`}>
      {steps.map((s, i) => {
        const done = s.status === 'success', next = steps[i + 1]?.status
        return (
          <li key={s.step} className={`relative grid grid-cols-[28px_1fr] gap-x-3 last:pb-0 ${tall ? 'pb-4' : 'pb-6 lg:block lg:pr-4 lg:pb-0'}`}>
            {i < steps.length - 1 && <span aria-hidden className={`absolute top-3 left-[10px] h-full w-1 ${tall ? '' : 'lg:top-[10px] lg:left-3 lg:h-1 lg:w-full'} ${done && next === 'success' ? 'bg-trail' : 'bg-line'}`} />}
            <span aria-hidden className={`relative mt-0.5 grid size-6 place-items-center rounded-full border-4 ${done ? 'border-trail bg-trail' : s.status === 'failed' ? 'border-bad bg-white' : s.status === 'running' ? 'border-trail bg-white' : 'border-line bg-white'}`} />
            <div className={tall ? 'flex items-center justify-between gap-3' : 'lg:mt-3'}><Link to={`/staff/pipeline/steps/${s.step}`} className="link">{stepName(s.step)}</Link><div className={tall ? '' : 'mt-1'}><Tag is={s.status} /></div>{children?.(i)}</div>
          </li>
        )
      })}
    </ol>
  )
}

export function Sql({ text, label }: { text: string; label: string }) {
  return <pre tabIndex={0} role="region" aria-label={label} className="overflow-x-auto rounded-field bg-mist p-4 font-mono text-sm leading-relaxed">{text}</pre>
}
export function Diff({ lines, label }: { lines: DiffLine[]; label: string }) {
  if (lines.every((l) => l.kind === ' ')) return <p className="text-muted">There is no difference.</p>
  return (
    <div tabIndex={0} role="region" aria-label={label} className="overflow-x-auto rounded-field border border-line py-2 font-mono text-sm leading-relaxed"><div className="w-max min-w-full">
      {lines.map((l, i) => <div key={i} className={`px-3 whitespace-pre ${l.kind === '+' ? 'bg-ok-tint' : l.kind === '-' ? 'bg-bad-tint' : ''}`}><span className="sr-only">{l.kind === '+' ? 'Added: ' : l.kind === '-' ? 'Removed: ' : ''}</span><span aria-hidden className="mr-3 text-muted select-none">{l.kind}</span>{l.text}</div>)}
    </div></div>
  )
}
