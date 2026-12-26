import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { dayAndTime, longDate, shortDate } from '../../lib/format'
import { isOpen, seconds, staff, triggers, useStaff, type Me, type Paged, type Run, type RunRow, type StepNow } from '../../lib/staff'
import { Box, Confirm, Head, Pages, Scroll, Steps, Tag, Wait } from './parts'

export function Pipeline({ me }: { me: Me }) {
  const now = useStaff<{ steps: StepNow[]; last_run: Run | null }>('/pipeline', { every: (d) => (isOpen(d?.last_run) ? 1000 : false) })
  const [page, setPage] = useState(1)
  const open = isOpen(now.data?.last_run)
  const runs = useStaff<Paged<RunRow>>(`/pipeline/runs?page=${page}`, { every: (d) => (open || d?.rows.some(isOpen) ? 1000 : false) })
  const [ask, setAsk] = useState(false)
  const client = useQueryClient()
  const go = useNavigate()
  const run = useMutation({ mutationFn: () => staff<{ run_id: number }>('POST', '/pipeline/runs'), onSuccess: (r) => { void client.invalidateQueries(); go(`/staff/pipeline/runs/${r.run_id}`) } })
  return (
    <>
      <Head title="Pipeline" note="Five steps turn the scans into the on-time results.">{me.role !== 'operations' && <button type="button" className="btn" disabled={open} onClick={() => setAsk(true)}>{open ? 'A run is open' : 'Run now'}</button>}</Head>
      <Box title="Steps"><Wait q={now}>{(d) => <Steps steps={d.steps.map((s) => ({ step: s.step, status: d.last_run?.steps.find((x) => x.step === s.step)?.status ?? 'waiting' }))}>{(i) => { const s = d.steps[i]!; return <div className="mt-2 text-sm leading-snug lg:pr-2"><p>Version {s.version}, {s.deployed_by}, {shortDate(s.deployed_at)}</p><p className="mt-1 text-muted">{s.purpose}</p></div> }}</Steps>}</Wait></Box>
      <Box title="Runs" className="mt-5"><Wait q={runs}>{(d) => <><Scroll label="Runs"><table className="tbl"><thead><tr><th>Run</th><th>Company date</th><th>Started because</th><th>By</th><th>Asked for at</th><th className="num">Took</th><th>State</th></tr></thead><tbody>{d.rows.map((r) => <tr key={r.id}><td><Link className="link" to={`/staff/pipeline/runs/${r.id}`}>Run {r.id}</Link></td><td>{longDate(r.business_date)}</td><td>{triggers[r.trigger]}</td><td>{r.requested_by}</td><td>{dayAndTime(r.requested_at)}</td><td className="num">{seconds(r.duration_ms)}</td><td><Tag is={r.status} /></td></tr>)}</tbody></table></Scroll><Pages page={d.page} pages={d.pages} go={setPage} /></>}</Wait></Box>
      {ask && <Confirm title="Run the pipeline now?" action="Run now" busy={run.isPending} error={run.error?.message} onConfirm={() => run.mutate()} onClose={() => { setAsk(false); run.reset() }}><p>All five steps are calculated again with their newest versions: {now.data?.steps.map((s) => `${s.step} ${s.version}`).join(', ')}.</p><p>The results on the public site change when the run has finished. If a step fails, the results of now stay.</p></Confirm>}
    </>
  )
}
