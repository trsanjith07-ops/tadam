import { useMutation, useQuery } from '@tanstack/react-query'
import { ChevronLeft, CircleHelp, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { articles, fillTimes, searchArticles, topQuestions, type Article } from '../content/help'
import { api, ApiError } from '../lib/api'
import { Field, focusFirstProblem, Notice } from './ui'

/** Opens the help panel from anywhere, on one article if a slug is given. */
export const openHelp = (slug?: string) => dispatchEvent(new CustomEvent('tadam-help', { detail: slug }))

const empty = { name: '', contact: '', topic: 'Tracking', tracking_no: '', message: '' }
const required = { name: 'Enter your name.', contact: 'Enter a phone number or an email address.', message: 'Write what you need help with.' } as const

/** The text of one article, with today's promised times. */
export function ArticleText({ article }: { article: Article }) {
  const services = useQuery({ queryKey: ['services'], queryFn: api.services })
  return <div className="max-w-[62ch] space-y-4">{article.body.map((p) => <p key={p}>{fillTimes(p, services.data)}</p>)}</div>
}

export function ContactForm() {
  const [v, setV] = useState(empty)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const form = useRef<HTMLFormElement>(null)
  const send = useMutation({ mutationFn: () => api.help(v), onError: (e) => { if (e instanceof ApiError) { setErrors(e.fields); focusFirstProblem(form.current) } } })
  const check = (k: keyof typeof required) => setErrors((e) => { const { [k]: _, ...rest } = e; return v[k].trim() ? rest : { ...rest, [k]: required[k] } })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const bad = Object.fromEntries(Object.entries(required).filter(([k]) => !v[k as keyof typeof required].trim()))
    setErrors(bad)
    if (Object.keys(bad).length) focusFirstProblem(form.current)
    else send.mutate()
  }
  const forget = (k: string) => setErrors(({ [k]: _, ...rest }) => rest)
  // A message goes away while typing. On leaving the field it would move the button away under the pointer.
  const text = (k: keyof typeof empty) => ({ value: v[k], onChange: (e: { target: { value: string } }) => { setV({ ...v, [k]: e.target.value }); forget(k) } })
  if (send.isSuccess) return <Notice tone="ok">Your message is saved. Our staff read messages during the working day and answer to the contact you gave.</Notice>
  return (
    <form ref={form} onSubmit={submit} noValidate className="space-y-5">
      <Field label="Your name" error={errors.name}>{(p) => <input {...p} {...text('name')} onBlur={() => check('name')} autoComplete="name" maxLength={100} className="field" />}</Field>
      <Field label="Phone or email" error={errors.contact}>{(p) => <input {...p} {...text('contact')} onBlur={() => check('contact')} maxLength={120} className="field" />}</Field>
      <Field label="Topic">{(p) => <select {...p} {...text('topic')} className="field">{['Tracking', 'Sending', 'Delivery', 'Problems'].map((t) => <option key={t}>{t}</option>)}</select>}</Field>
      <Field label="Tracking number (optional)">{(p) => <input {...p} {...text('tracking_no')} maxLength={20} autoComplete="off" className="field font-mono" />}</Field>
      <Field label="Message" error={errors.message}>{(p) => <textarea {...p} {...text('message')} onBlur={() => check('message')} rows={4} maxLength={2000} className="field py-2.5" />}</Field>
      {send.isError && !Object.keys(errors).length && <Notice>{send.error.message}</Notice>}
      <button className="btn w-full" disabled={send.isPending}>Send message</button>
    </form>
  )
}

export function HelpPanel() {
  const panel = useRef<HTMLDialogElement>(null)
  const [q, setQ] = useState('')
  const [view, setView] = useState<'list' | 'contact' | Article>('list')
  useEffect(() => {
    const go = () => panel.current?.close()
    addEventListener('tadam-page', go)
    const open = (e: Event) => { const slug = (e as CustomEvent<string | undefined>).detail; setView(articles.find((a) => a.slug === slug) ?? 'list'); panel.current?.showModal() }
    addEventListener('tadam-help', open)
    return () => { removeEventListener('tadam-help', open); removeEventListener('tadam-page', go) }
  }, [])
  const found = q.trim() ? searchArticles(q) : topQuestions
  return (
    <>
      {/* On phones this button would cover others, so there it is in the header. */}
      <button type="button" onClick={() => openHelp()} className="on-dark no-print fixed right-6 bottom-6 z-20 flex h-12 items-center gap-2 rounded-field border border-white/30 bg-forest px-4 font-semibold text-white transition-colors duration-[120ms] hover:bg-forest-deep max-md:hidden">
        <CircleHelp size={22} aria-hidden />Help
      </button>
      <dialog ref={panel} aria-label="Help" onClick={(e) => { if (e.target === panel.current) panel.current.close() }} className="panel overflow-y-auto bg-white">
        <div className="flex min-h-full flex-col">
          <div className="on-dark flex h-16 shrink-0 items-center justify-between bg-forest pr-2 pl-6 text-white"><h2 className="text-xl font-medium">Help</h2>
            <button type="button" aria-label="Close help" onClick={() => panel.current?.close()} className="grid size-12 place-items-center"><X aria-hidden /></button></div>
          <div className="flex-1 p-6">
            {view !== 'list' && <button type="button" onClick={() => setView('list')} className="link mb-5 inline-flex min-h-8 items-center gap-1"><ChevronLeft size={18} aria-hidden />All questions</button>}
            {view === 'list' && (
              <>
                <Field label="Search the help articles">{(p) => <input {...p} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="For example: late, label, cancel" className="field" />}</Field>
                <ul className="mt-6" aria-live="polite">
                  {found.map((a) => <li key={a.slug} className="border-b border-line"><button type="button" onClick={() => setView(a)} className="w-full py-3.5 text-left font-medium hover:text-trail">{a.title}</button></li>)}
                </ul>
                {!found.length && <p className="mt-6">No article has these words. Try one word, or send us a message.</p>}
                <h3 className="t-small mt-10">Still stuck?</h3>
                <p className="mt-1 mb-4 text-muted">Write to us and leave a phone number or email.</p>
                <button type="button" onClick={() => setView('contact')} className="btn-quiet">Write a message</button>
              </>
            )}
            {view === 'contact' && <><h3 className="t-small mb-5">Write a message</h3><ContactForm /></>}
            {typeof view === 'object' && <article><h3 className="t-small mb-4">{view.title}</h3><ArticleText article={view} /></article>}
          </div>
        </div>
      </dialog>
    </>
  )
}
