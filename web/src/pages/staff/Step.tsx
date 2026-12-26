import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Field, Notice } from '../../components/ui'
import { ApiError } from '../../lib/api'
import { dayAndTime } from '../../lib/format'
import { diffLines, staff, stepName, useStaff, type Draft, type Me, type StepFull, type Tried, type Version } from '../../lib/staff'
import { Box, Confirm, Diff, Head, Scroll, Sql, Wait } from './parts'

function Deploy({ s, sql, reason, close }: { s: StepFull; sql: string; reason: string; close: (done: boolean) => void }) {
  const now = s.versions[0]!
  const [expected] = useState(now.version)
  const [summary, setSummary] = useState(reason)
  const [missing, setMissing] = useState(false)
  const client = useQueryClient()
  const go = useMutation({ mutationFn: () => staff('POST', `/pipeline/steps/${s.step}/deploy`, { sql_text: sql, summary, expected_version: expected }), onSuccess: () => { void client.invalidateQueries({ queryKey: ['staff'] }); close(true) }, onError: (e) => { if (e instanceof ApiError && e.code === 'conflict') void client.invalidateQueries({ queryKey: ['staff'] }) } })
  return (
    <Confirm wide title={`Deploy version ${expected + 1} of ${s.step}?`} action="Deploy" busy={go.isPending} error={go.error?.message} onConfirm={() => { if (summary.trim()) go.mutate(); else setMissing(true) }} onClose={() => close(false)}>
      <p>It replaces version {expected}. Nothing is calculated until the next run.</p>
      <Diff label="What changes" lines={diffLines(now.sql_text, sql.trim().replace(/;$/, '').trimEnd())} />
      <Field label="Reason" hint="It is shown in the versions and in the change log." error={missing ? 'Write why you deploy this.' : undefined}>{(p) => <input {...p} className="field" maxLength={200} value={summary} onChange={(e) => { setSummary(e.target.value); setMissing(false) }} />}</Field>
    </Confirm>
  )
}

function Editor({ s, draft, close }: { s: StepFull; draft: Draft | null; close: () => void }) {
  const now = s.versions[0]!
  const [id, setId] = useState(draft?.id)
  const [title, setTitle] = useState(draft?.title ?? '')
  const [sql, setSql] = useState(draft?.sql_text ?? now.sql_text)
  const [needTitle, setNeedTitle] = useState(false)
  const [deploy, setDeploy] = useState(false)
  const client = useQueryClient()
  const check = useMutation({ mutationFn: () => staff<Tried>('POST', `/pipeline/steps/${s.step}/check`, { sql_text: sql }) })
  const save = useMutation({ mutationFn: () => staff<{ id: number }>(id ? 'PUT' : 'POST', id ? `/pipeline/drafts/${id}` : `/pipeline/steps/${s.step}/drafts`, { title, sql_text: sql }), onSuccess: (d) => { setId(d.id); void client.invalidateQueries({ queryKey: ['staff'] }) } })
  const changed = () => { check.reset(); save.reset() }
  return (
    <Box title={draft ? draft.title : 'New draft'} aside={<button type="button" className="link" onClick={close}>Close</button>}>
      <Field label="Title" error={needTitle ? 'Give the draft a title.' : undefined}>{(p) => <input {...p} className="field max-w-xl" maxLength={100} value={title} onChange={(e) => { setTitle(e.target.value); setNeedTitle(false); save.reset() }} />}</Field>
      <Field label="SQL" hint="One SELECT with the same columns as now." className="mt-4">{(p) => <textarea {...p} rows={Math.min(24, sql.split('\n').length + 2)} spellCheck={false} wrap="off" value={sql} onChange={(e) => { setSql(e.target.value); changed() }} className="field py-3 font-mono text-sm! leading-relaxed" />}</Field>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className="btn-quiet" disabled={save.isPending} onClick={() => (title.trim() ? save.mutate() : setNeedTitle(true))}>Save draft</button>
        <button type="button" className="btn-quiet" disabled={check.isPending} onClick={() => check.mutate()}>{check.isPending ? 'Checking…' : 'Check'}</button>
        <button type="button" className="btn" disabled={!check.data?.ok} aria-describedby="deploy-hint" onClick={() => setDeploy(true)}>Deploy</button>
      </div>
      <p id="deploy-hint" className="mt-2 text-sm text-muted">Check the SQL first. Then you can deploy it.</p>
      <div className="mt-4 grid gap-3" aria-live="polite">
        {save.isSuccess && <Notice tone="ok">The draft is saved.</Notice>}
        {(save.error ?? check.error) && <Notice>{(save.error ?? check.error)!.message}</Notice>}
        {check.data && <Notice tone={check.data.ok ? 'ok' : 'bad'}>{check.data.message}</Notice>}
        {check.data && check.data.rows.length > 0 && <><p className="text-muted">The first {check.data.rows.length} rows. Nothing was saved.</p><Scroll label="First rows"><table className="tbl"><thead><tr>{check.data.columns.map((c) => <th key={c.name}>{c.name}<br /><span className="font-normal text-muted">{c.type}</span></th>)}</tr></thead><tbody>{check.data.rows.map((r, i) => <tr key={i}>{r.map((x, j) => <td key={j}>{x === null ? <span className="text-muted">empty</span> : String(x)}</td>)}</tr>)}</tbody></table></Scroll></>}
      </div>
      <details className="mt-5"><summary className="link inline-block">Difference to version {now.version}</summary><div className="mt-3"><Diff label="Difference to the current version" lines={diffLines(now.sql_text, sql)} /></div></details>
      {deploy && <Deploy s={s} sql={sql} reason={title} close={(done) => { setDeploy(false); if (done) close() }} />}
    </Box>
  )
}

function Compare({ versions }: { versions: Version[] }) {
  const [a, setA] = useState(versions[1]!.version)
  const [b, setB] = useState(versions[0]!.version)
  const text = (n: number) => versions.find((v) => v.version === n)?.sql_text ?? ''
  const pick = (label: string, value: number, set: (n: number) => void) => <Field label={label}>{(p) => <select {...p} className="field" value={value} onChange={(e) => set(Number(e.target.value))}>{versions.map((v) => <option key={v.version} value={v.version}>Version {v.version}</option>)}</select>}</Field>
  return <Box title="Compare two versions"><div className="mb-4 grid max-w-md grid-cols-2 gap-4">{pick('Before', a, setA)}{pick('After', b, setB)}</div><Diff label={`Difference from version ${a} to version ${b}`} lines={diffLines(text(a), text(b))} /></Box>
}

export function Step({ me }: { me: Me }) {
  const { step = '' } = useParams()
  return <StepPage key={step} step={step} me={me} />
}
function StepPage({ step, me }: { step: string; me: Me }) {
  const q = useStaff<StepFull>(`/pipeline/steps/${encodeURIComponent(step)}`)
  const [edit, setEdit] = useState<Draft | 'new' | null>(null)
  const [back, setBack] = useState<Version | null>(null)
  const [remove, setRemove] = useState<Draft | null>(null)
  const client = useQueryClient()
  const del = useMutation({ mutationFn: (id: number) => staff('DELETE', `/pipeline/drafts/${id}`), onSuccess: () => { setRemove(null); void client.invalidateQueries({ queryKey: ['staff'] }) } })
  const may = me.role !== 'operations'
  return (
    <Wait q={q} tall="h-[600px]">{(s) => {
      const now = s.versions[0]!
      return (
        <>
          <Head title={stepName(s.step)} note={`Step ${s.position} of 5. ${s.purpose}`}><Link to="/staff/pipeline" className="btn-quiet">Pipeline</Link></Head>
          <div className="grid gap-5">
            <Box title={`Current SQL, version ${now.version}`} aside={<span className="text-muted">{now.deployed_by}, {dayAndTime(now.deployed_at)}</span>}><Sql text={now.sql_text} label="Current SQL" /></Box>
            <Box title="Drafts" aside={may && edit === null && <button type="button" className="btn-quiet" onClick={() => setEdit('new')}>New draft</button>}>
              {s.drafts.length ? <ul>{s.drafts.map((d) => <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3"><div><p className="font-medium">{d.title}</p><p className="text-sm text-muted">{d.author}, {dayAndTime(d.updated_at)}</p></div>{may ? <div className="flex gap-3"><button type="button" className="btn-quiet" onClick={() => setEdit(d)}>Open draft</button><button type="button" className="btn-quiet" onClick={() => setRemove(d)}>Delete</button></div> : <details className="w-full"><summary className="link inline-block">Show the SQL</summary><div className="mt-3"><Sql text={d.sql_text} label={d.title} /></div></details>}</li>)}</ul> : <p className="text-muted">There are no drafts for this step.</p>}
            </Box>
            {edit && <Editor key={edit === 'new' ? 'new' : edit.id} s={s} draft={edit === 'new' ? null : edit} close={() => setEdit(null)} />}
            <Box title="Versions"><Scroll label="Versions"><table className="tbl"><thead><tr><th>Version</th><th>Reason</th><th>By</th><th>Deployed</th><th>Checksum</th>{may && <th><span className="sr-only">Action</span></th>}</tr></thead><tbody>{s.versions.map((v, i) => <tr key={v.version}><td>{v.version}{i === 0 && ', current'}</td><td>{v.summary}</td><td>{v.deployed_by}</td><td>{dayAndTime(v.deployed_at)}</td><td className="font-mono text-sm">{v.sha256.slice(0, 10)}</td>{may && <td>{i > 0 && v.sql_text !== now.sql_text && <button type="button" className="link" onClick={() => setBack(v)}>Deploy again</button>}</td>}</tr>)}</tbody></table></Scroll></Box>
            {s.versions.length > 1 && <Compare key={now.version} versions={s.versions} />}
          </div>
          {back && <Deploy s={s} sql={back.sql_text} reason={`Back to version ${back.version}`} close={() => setBack(null)} />}
          {remove && <Confirm title="Delete this draft?" action="Delete draft" busy={del.isPending} error={del.error?.message} onConfirm={() => del.mutate(remove.id)} onClose={() => { setRemove(null); del.reset() }}><p>“{remove.title}” by {remove.author} is removed for everybody. The deployed versions stay.</p></Confirm>}
        </>
      )
    }}</Wait>
  )
}
