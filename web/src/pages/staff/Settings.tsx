import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Field } from '../../components/ui'
import { api, ApiError } from '../../lib/api'
import { longDate, rupees } from '../../lib/format'
import type { Service } from '../../lib/types'
import { isOpen, roles, staff, useStaff, type Me, type Role, type Run, type User } from '../../lib/staff'
import { Box, Confirm, Head, Scroll, Wait } from './parts'

const tomorrow = (d: string) => new Date(Date.parse(`${d}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)

function CloseDay() {
  const company = useQuery({ queryKey: ['company'], queryFn: api.company })
  const now = useStaff<{ last_run: Run | null }>('/pipeline', { every: (d) => (isOpen(d?.last_run) ? 1000 : false) })
  const [ask, setAsk] = useState(false)
  const client = useQueryClient()
  const go = useNavigate()
  const close = useMutation({ mutationFn: () => staff<{ run_id: number }>('POST', '/day/close'), onSuccess: (r) => { void client.invalidateQueries(); go(`/staff/pipeline/runs/${r.run_id}`) } })
  const date = company.data?.business_date
  const open = isOpen(now.data?.last_run)
  return (
    <Box title="Company date">
      <div id="day" className="flex scroll-mt-10 flex-wrap items-center justify-between gap-4"><div><p className="text-[28px] leading-tight font-light">{date ? longDate(date) : '…'}</p><p className="mt-1 max-w-[60ch] text-muted">The business has its own date. It moves on only when somebody closes the day.</p></div><button type="button" className="btn" disabled={!date || open} onClick={() => setAsk(true)}>{open ? 'A run is open' : 'Close the day'}</button></div>
      {ask && date && <Confirm title={`Close ${longDate(date)}?`} action="Close the day" busy={close.isPending} error={close.error?.message} onConfirm={() => close.mutate()} onClose={() => { setAsk(false); close.reset() }}><p>The company date moves to {longDate(tomorrow(date))}. All scans of that day are added, and the pipeline starts.</p><p>The date cannot go back.</p></Confirm>}
    </Box>
  )
}

function ServiceRow({ s }: { s: Service }) {
  const start = { base: String(s.base_paise / 100), extra: String(s.per_500g_paise / 100), days: String(s.days) }
  const [v, setV] = useState(start)
  const [ask, setAsk] = useState(false)
  const client = useQueryClient()
  const body = { base_paise: Math.round(Number(v.base) * 100), per_500g_paise: Math.round(Number(v.extra) * 100), days: Number(v.days) }
  const save = useMutation({ mutationFn: () => staff('PATCH', `/services/${s.code}`, body), onSuccess: () => { setAsk(false); void client.invalidateQueries() } })
  const lines = [body.base_paise !== s.base_paise && `First 500 g: ${rupees(s.base_paise)} becomes ${rupees(body.base_paise)}`, body.per_500g_paise !== s.per_500g_paise && `Each 500 g more: ${rupees(s.per_500g_paise)} becomes ${rupees(body.per_500g_paise)}`, body.days !== s.days && `Days: ${s.days} becomes ${body.days}`].filter(Boolean)
  const good = v.base !== '' && v.extra !== '' && body.base_paise >= 100 && body.per_500g_paise >= 0 && Number.isInteger(body.days) && body.days >= 1 && body.days <= 7
  const input = (k: keyof typeof v, label: string, step = '1') => <input aria-label={`${s.name}: ${label}`} type="number" min={k === 'extra' ? 0 : 1} max={k === 'days' ? 7 : 10000} step={step} className="field w-28" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
  return (
    <tr><th scope="row" className="text-ink!">{s.name}</th><td>{input('base', 'first 500 g in rupees', '0.5')}</td><td>{input('extra', 'each 500 g more in rupees', '0.5')}</td><td>{input('days', 'days from 1 to 7')}</td>
      <td><button type="button" className="btn-quiet disabled:opacity-50" disabled={!lines.length || !good} onClick={() => setAsk(true)}>Save<span className="sr-only"> {s.name}</span></button>
        {ask && <Confirm title={`Change ${s.name}?`} action="Save changes" busy={save.isPending} error={save.error?.message} onConfirm={() => save.mutate()} onClose={() => { setAsk(false); save.reset() }}><ul className="list-disc pl-5">{lines.map((l) => <li key={String(l)}>{l}</li>)}</ul><p>This is used for new bookings at once. Parcels that are booked already keep their price and date.</p></Confirm>}</td></tr>
  )
}

function Users({ me }: { me: Me }) {
  const q = useStaff<User[]>('/users')
  const client = useQueryClient()
  const [ask, setAsk] = useState<{ user: User; change: { role?: Role; active?: boolean }; text: string } | null>(null)
  const [reset, setReset] = useState<User | null>(null)
  const [add, setAdd] = useState(false)
  const done = () => { setAsk(null); setReset(null); setAdd(false); void client.invalidateQueries() }
  const change = useMutation({ mutationFn: (x: { id: number; body: unknown }) => staff('PATCH', `/users/${x.id}`, x.body), onSuccess: done })
  const create = useMutation({ mutationFn: (body: unknown) => staff('POST', '/users', body), onSuccess: done })
  const [v, setV] = useState({ name: '', email: '', role: 'operations' as Role, password: '' })
  const errors = create.error instanceof ApiError ? create.error.fields : {}
  const cancel = () => { setAsk(null); setReset(null); setAdd(false); change.reset(); create.reset() }
  const role = (value: Role, on: (r: Role) => void, label?: string, id?: string) => <select id={id} aria-label={label} className="field min-w-36" value={value} onChange={(e) => on(e.target.value as Role)}>{Object.entries(roles).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
  return (
    <Box title="Users and roles" aside={<button type="button" className="btn-quiet" onClick={() => { setV({ name: '', email: '', role: 'operations', password: '' }); setAdd(true) }}>Add a user</button>}>
      <Wait q={q}>{(d) => <Scroll label="Users"><table className="tbl"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>State</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{d.map((u) => <tr key={u.id}><td className="font-medium">{u.name}{u.email === me.email && ' (you)'}</td><td>{u.email}</td>
        <td>{role(u.role, (r) => setAsk({ user: u, change: { role: r }, text: `${u.name} changes from ${roles[u.role]} to ${roles[r]}. This is used at once.` }), `Role of ${u.name}`)}</td><td>{u.active ? 'Active' : 'Switched off'}</td>
        <td><div className="flex gap-4 whitespace-nowrap"><button type="button" className="link" onClick={() => { setV({ ...v, password: '' }); setReset(u) }}>New password</button><button type="button" className="link" onClick={() => setAsk({ user: u, change: { active: !u.active }, text: u.active ? `${u.name} is logged out now and cannot log in again until an admin switches the user on.` : `${u.name} can log in again.` })}>{u.active ? 'Switch off' : 'Switch on'}</button></div></td></tr>)}</tbody></table></Scroll>}</Wait>
      {ask && <Confirm title={`Change ${ask.user.name}?`} action="Save changes" busy={change.isPending} error={change.error?.message} onConfirm={() => change.mutate({ id: ask.user.id, body: ask.change })} onClose={cancel}><p>{ask.text}</p></Confirm>}
      {reset && <Confirm title={`New password for ${reset.name}`} action="Set password" busy={change.isPending} error={change.error instanceof ApiError && change.error.fields.password ? undefined : change.error?.message} onConfirm={() => change.mutate({ id: reset.id, body: { password: v.password } })} onClose={cancel}><p>{reset.name} is logged out everywhere and needs the new password.</p><Field label="New password" hint="At least 10 characters." error={change.error instanceof ApiError && change.error.fields.password ? 'Use at least 10 characters.' : undefined}>{(p) => <input {...p} type="password" autoComplete="new-password" className="field" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} />}</Field></Confirm>}
      {add && <Confirm title="Add a user" action="Add user" busy={create.isPending} error={create.error && !Object.keys(errors).length ? create.error.message : undefined} onConfirm={() => create.mutate(v)} onClose={cancel}>
        <Field label="Name" error={errors.name && 'Enter the name.'}>{(p) => <input {...p} className="field" value={v.name} maxLength={100} onChange={(e) => setV({ ...v, name: e.target.value })} />}</Field>
        <Field label="Email" error={errors.email && (errors.email.startsWith('A user') ? errors.email : 'Enter a complete email.')}>{(p) => <input {...p} type="email" className="field" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />}</Field>
        <Field label="Role">{(p) => role(v.role, (r) => setV({ ...v, role: r }), undefined, p.id)}</Field>
        <Field label="Password" hint="At least 10 characters." error={errors.password && 'Use at least 10 characters.'}>{(p) => <input {...p} type="password" autoComplete="new-password" className="field" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} />}</Field></Confirm>}
    </Box>
  )
}

export function Settings({ me }: { me: Me }) {
  const services = useQuery({ queryKey: ['services'], queryFn: api.services })
  return (
    <>
      <Head title="Settings" />
      <div className="grid gap-5"><CloseDay />
        {me.role === 'admin' && <><Box title="Services and prices"><Wait q={services}>{(d) => <Scroll label="Services and prices"><table className="tbl"><thead><tr><th>Service</th><th>First 500 g, ₹</th><th>Each 500 g more, ₹</th><th>Days</th><th><span className="sr-only">Save</span></th></tr></thead><tbody>{d.map((s) => <ServiceRow key={`${s.code}${s.base_paise}${s.per_500g_paise}${s.days}`} s={s} />)}</tbody></table></Scroll>}</Wait></Box><Users me={me} /></>}
      </div>
    </>
  )
}
