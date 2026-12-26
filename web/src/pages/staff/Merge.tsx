import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { Field, Notice } from '../../components/ui'
import { ApiError } from '../../lib/api'
import { staff, useStaff, type MergePlan, type StationRow } from '../../lib/staff'
import { Box, Confirm, Head } from './parts'

export function Merge() {
  const stations = useStaff<StationRow[]>('/stations')
  const client = useQueryClient()
  const [v, setV] = useState({ first: '', second: '', new_code: '', new_name: '', confirm: '' })
  const [ask, setAsk] = useState(false)
  const [early, setEarly] = useState<Record<string, string>>({})
  const preview = useMutation({ mutationFn: (x: { first: string; second: string }) => staff<MergePlan>('POST', '/stations/merge/preview', x) })
  const merge = useMutation({ mutationFn: () => staff<{ code: string; name: string; change_id: string }>('POST', '/stations/merge', v), onSuccess: () => { setAsk(false); void client.invalidateQueries() } })
  const active = (stations.data ?? []).filter((s) => s.active && s.kind === 'station')
  const pick = (k: 'first' | 'second', code: string) => { const n = { ...v, [k]: code }; setV(n); merge.reset(); if (n.first && n.second) preview.mutate({ first: n.first, second: n.second }); else preview.reset() }
  const bad = preview.error instanceof ApiError ? preview.error.fields : {}
  const errors = { ...early, ...(merge.error instanceof ApiError ? merge.error.fields : {}) }
  const plan = preview.data
  const edit = (k: 'new_code' | 'new_name' | 'confirm', x: string) => { setV({ ...v, [k]: x }); setEarly({}); if (merge.isError) merge.reset() }
  const next = () => {
    const e: Record<string, string> = {}
    if (!v.new_name.trim()) e.new_name = 'Enter a name for the new station.'
    if (!/^[A-Z]{3}$/.test(v.new_code)) e.new_code = 'Use exactly 3 capital letters.'
    else if (stations.data?.some((s) => s.code === v.new_code)) e.new_code = 'This code was used before. Choose a new one.'
    setEarly(e)
    if (!Object.keys(e).length) { setV({ ...v, confirm: '' }); setAsk(true) }
  }
  if (merge.data) return <><Head title="The stations are merged" /><Box><p>{merge.data.name} ({merge.data.code}) replaces {v.first} and {v.second}. The change is in the log as {merge.data.change_id}.</p><p className="mt-2 text-muted">Its first parcels are delivered when the next day is closed.</p><div className="mt-5 flex flex-wrap gap-3"><Link className="btn" to={`/staff/stations/${merge.data.code}`}>Open {merge.data.name}</Link><Link className="btn-quiet" to="/staff/changes">See the change log</Link></div></Box></>
  const select = (k: 'first' | 'second', label: string, hint: string) => <Field label={label} hint={hint} error={bad[k]}>{(p) => <select {...p} className="field" value={v[k]} onChange={(e) => pick(k, e.target.value)}><option value="">Choose a station</option>{active.map((s) => <option key={s.code} value={s.code}>{s.city}: {s.name} ({s.code})</option>)}</select>}</Field>
  return (
    <>
      <Head title="Merge two stations" note="Two active stations in the same city become one new station." ><Link to="/staff/stations" className="btn-quiet">All stations</Link></Head>
      <div className="grid gap-5">
        <Box title="Which stations?"><div className="grid gap-4 md:grid-cols-2">{select('first', 'First station', 'The new station keeps the promised times of this one.')}{select('second', 'Second station', 'It must have the same promised times.')}</div>{preview.isError && <div className="mt-4"><Notice>{preview.error.message}</Notice></div>}</Box>
        {plan && (
          <>
            <Box title="What will change"><ul className="list-disc space-y-1.5 pl-5">
              <li>{plan.first.name} ({plan.first.code}) and {plan.second.name} ({plan.second.code}) in {plan.city} are closed.</li>
              <li>The new station opens every day from {plan.opens} to {plan.closes}.</li>
              <li>It keeps the promised times of {plan.first.code}: {Object.entries(plan.promised_times).map(([s, t]) => `${s.toLowerCase()} ${t}`).join(', ')}.</li>
              <li>{plan.parcels_on_the_way} parcels that are on the way go to the new station. On the last day the two stations had {plan.parcels_last_day} parcels.</li>
              <li>Earlier parcels, scans and promises stay as they are.</li></ul></Box>
            <Box title="The new station"><div className="grid gap-4 md:grid-cols-2">
              <Field label="Name" error={errors.new_name}>{(p) => <input {...p} className="field" maxLength={100} value={v.new_name} onChange={(e) => edit('new_name', e.target.value)} placeholder={`For example: ${plan.first.name} ${plan.second.name}`} />}</Field>
              <Field label="Code" hint="3 capital letters, never used before." error={errors.new_code}>{(p) => <input {...p} className="field font-mono" maxLength={3} value={v.new_code} onChange={(e) => edit('new_code', e.target.value.toUpperCase())} />}</Field></div>
              <button type="button" className="btn mt-5" onClick={next}>Merge stations</button></Box>
          </>
        )}
      </div>
      {ask && plan && <Confirm title={`Merge ${plan.first.name} and ${plan.second.name}?`} action="Merge stations" busy={merge.isPending} error={merge.error?.message} onConfirm={() => merge.mutate()} onClose={() => { setAsk(false); merge.reset() }}>
        <p>{plan.first.code} and {plan.second.code} are closed, and {v.new_name.trim()} ({v.new_code}) takes over. There is no button to undo this.</p>
        <Field label={`Type ${v.new_code} to confirm`} error={errors.confirm}>{(p) => <input {...p} className="field font-mono" maxLength={3} autoComplete="off" value={v.confirm} onChange={(e) => edit('confirm', e.target.value.toUpperCase())} />}</Field></Confirm>}
    </>
  )
}
