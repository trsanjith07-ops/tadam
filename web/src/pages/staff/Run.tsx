import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Link, useParams } from 'react-router'
import { count, dayAndTime, longDate, weekdayDate } from '../../lib/format'
import { isOpen, percent, seconds, stepName, triggers, useStaff, type Run } from '../../lib/staff'
import { Box, Head, Steps, Tag, Wait } from './parts'

export function RunPage() {
  const { id = '' } = useParams()
  const client = useQueryClient()
  const q = useStaff<Run>(`/pipeline/runs/${encodeURIComponent(id)}`, { every: (d) => (isOpen(d) ? 1000 : false) })
  const status = q.data?.status
  useEffect(() => { if (status === 'success' || status === 'failed') void client.invalidateQueries({ predicate: (x) => x.queryKey[1] !== `/pipeline/runs/${id}` && x.queryKey[0] !== 'me' }) }, [status, client, id])
  return (
    <Wait q={q}>{(r) => (
      <>
        <Head title={`Run ${r.id}`} note={<span className="inline-flex flex-wrap items-center gap-2"><Tag is={r.status} />{triggers[r.trigger]} by {r.requested_by}, {dayAndTime(r.requested_at)}, for {longDate(r.business_date)}{r.duration_ms !== null && `, took ${seconds(r.duration_ms)}`}</span>}><Link to="/staff/pipeline" className="btn-quiet">Pipeline</Link></Head>
        <div aria-live="polite" className="sr-only">{isOpen(r) ? 'The run is open.' : r.status === 'success' ? 'The run has finished.' : 'The run has failed.'}</div>
        <Box><Steps steps={r.steps} /></Box>
        {r.status === 'success' && r.published && <Box className="mt-5" title="Published"><p>{weekdayDate(r.published.day)}: <strong className="font-medium">{percent(r.published.on_time_pct)}</strong> on time, {count(r.published.late)} of {count(r.published.parcels)} parcels late. <Link className="link" to="/staff">Open the dashboard</Link></p></Box>}
        {r.status === 'failed' && <Box className="mt-5"><p>This run changed nothing. The results of the last good run are still in use.</p></Box>}
        <Box title="Every step" className="mt-5"><ul>{r.steps.map((s) => <li key={s.step} className="border-t border-line py-4"><div className="flex flex-wrap items-center gap-x-4 gap-y-1"><Link className="link" to={`/staff/pipeline/steps/${s.step}`}>{stepName(s.step)}</Link><Tag is={s.status} /><span className="text-muted">{[s.version && `version ${s.version}`, s.rows_out !== null && `${count(s.rows_out)} rows`, seconds(s.duration_ms)].filter(Boolean).join(', ')}</span></div>{s.log && <pre className={`mt-2 overflow-x-auto rounded-field p-3 font-mono text-sm whitespace-pre-wrap ${s.status === 'failed' ? 'bg-bad-tint text-bad' : 'bg-mist'}`}>{s.log}</pre>}</li>)}</ul></Box>
      </>
    )}</Wait>
  )
}
