import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Link } from 'react-router'
import { count, dayAndTime, weekdayDate } from '../../lib/format'
import { isOpen, percent, seconds, triggers, useStaff, type DashboardData } from '../../lib/staff'
import { OnTimeChart } from './Chart'
import { Box, Head, Steps, Tag, Wait } from './parts'

export function Dashboard() {
  const q = useStaff<DashboardData>('/dashboard', { every: (d) => (isOpen(d?.last_run) ? 1000 : false) })
  const client = useQueryClient()
  const open = isOpen(q.data?.last_run)
  useEffect(() => { if (!open) void client.invalidateQueries({ queryKey: ['company'] }) }, [open, client])
  return (
    <>
      <Head title="Dashboard" />
      <Wait q={q} tall="h-[600px]">{(d) => {
        const day = d.last_day, run = d.last_run
        const finished = run?.steps.filter((s) => s.status === 'success').length ?? 0
        if (!day) return <p>There are no results yet. They appear after the first pipeline run.</p>
        const most = Math.max(1, ...d.late_by_station.map((s) => s.late))
        return (
          <div className="grid gap-5 xl:grid-cols-12">
            {d.lower_than_usual && d.usual && (
              <div role="status" className="rounded-panel border border-late bg-late-tint p-4 md:px-6 xl:col-span-12"><p className="text-[19px] font-medium text-late">On-time delivery is lower than usual</p>
                <p className="mt-1">{weekdayDate(day.day)}: {percent(day.on_time_pct)}. Usual for this weekday: {percent(d.usual.on_time_pct)}. {run && (isOpen(run) ? 'A pipeline run is open.' : finished === run.steps.length ? 'Every pipeline step finished.' : `${finished} of ${run.steps.length} pipeline steps finished.`)}</p></div>
            )}
            <Box className="xl:col-span-4">
              <h2 className="text-[19px] font-medium">On time on {weekdayDate(day.day)}</h2>
              <p className="mt-2 text-[72px] leading-none font-light tracking-tight">{percent(day.on_time_pct)}</p>
              {day.first_published != null && day.first_published !== day.on_time_pct && <p className="mt-2 text-muted">First published as {percent(day.first_published)}</p>}
              <dl className="mt-6 border-t border-line [&>div]:flex [&>div]:justify-between [&>div]:border-b [&>div]:border-line [&>div]:py-2.5 [&_dd]:font-medium [&_dd]:tabular-nums [&_dt]:text-muted">
                <div><dt>Usual for this weekday</dt><dd>{d.usual ? percent(d.usual.on_time_pct) : 'Not known yet'}</dd></div>
                <div><dt>Parcels delivered</dt><dd>{count(day.parcels)}</dd></div>
                <div><dt>Late parcels</dt><dd><Link className="link" to={`/staff/parcels?date_from=${day.day}&date_to=${day.day}&late=true`}>{count(day.late)}</Link></dd></div>
              </dl>
              {d.usual && <p className="mt-3 text-sm text-muted">Usual is the middle value of the last {d.usual.weeks} {weekdayDate(day.day).split(' ')[0]}s, as first published.</p>}
            </Box>
            <Box title="On time, last 8 weeks" className="xl:col-span-8"><OnTimeChart days={d.days} /></Box>
            <Box title="Late parcels by station" className="xl:col-span-6">
              <table className="tbl"><thead><tr><th>Delivery station</th><th><span className="sr-only">Bar</span></th><th className="num">Late</th><th className="num">Parcels</th></tr></thead>
                <tbody>{d.late_by_station.map((s) => <tr key={s.code} title={`${s.name}: ${s.late} of ${s.parcels} late`}><td><Link className="link" to={`/staff/stations/${s.code}`}>{s.name}</Link></td><td className="w-[38%]"><svg viewBox="0 0 100 10" preserveAspectRatio="none" className="h-2.5 w-full" aria-hidden><rect width={(100 * s.late) / most} height="10" fill="#5E8A7F" /></svg></td><td className="num font-medium">{s.late}</td><td className="num">{s.parcels}</td></tr>)}</tbody></table>
            </Box>
            <Box title="Last pipeline run" className="xl:col-span-6" aside={run && <Tag is={run.status} />}>
              {run && <><p className="mb-5 text-muted"><Link className="link" to={`/staff/pipeline/runs/${run.id}`}>Run {run.id}</Link>, {triggers[run.trigger].toLowerCase()} by {run.requested_by}, {dayAndTime(run.requested_at)}{run.duration_ms !== null && `, took ${seconds(run.duration_ms)}`}</p>
                <div className="[&_ol]:grid-cols-1! [&_li]:grid! [&_li]:pb-4 [&_li>span:first-child:not(:only-child)]:top-3! [&_li>span:first-child:not(.size-6)]:left-[10px]! [&_li>span:first-child:not(.size-6)]:h-full! [&_li>span:first-child:not(.size-6)]:w-1! [&_li>div]:mt-0! [&_li>div]:flex [&_li>div]:items-center [&_li>div]:justify-between [&_li>div>div]:mt-0"><Steps steps={run.steps} /></div></>}
            </Box>
          </div>
        )
      }}</Wait>
    </>
  )
}
