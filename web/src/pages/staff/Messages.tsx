import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Notice } from '../../components/ui'
import { dayAndTime } from '../../lib/format'
import { staff, useStaff, type Message } from '../../lib/staff'
import { Box, Head, Wait } from './parts'

export function Messages() {
  const q = useStaff<Message[]>('/messages')
  const client = useQueryClient()
  const mark = useMutation({ mutationFn: (m: Message) => staff('PATCH', `/messages/${m.id}`, { answered: !m.answered_at }), onSuccess: () => client.invalidateQueries({ queryKey: ['staff', '/messages'] }) })
  return (
    <>
      <Head title="Messages" note="From the contact form. Answer by phone or email, then mark the message here." />
      {mark.isError && <div className="mb-4"><Notice>{mark.error.message}</Notice></div>}
      <Wait q={q}>{(d) => d.length === 0 ? <Box><p>There are no messages. New ones from the Help page appear here.</p></Box> : <ul className="grid gap-4">{d.map((m) => <li key={m.id}><Box>
        <div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><h2 className="text-[19px] font-medium">{m.topic}</h2><p className="text-muted">{m.name}, {m.contact}, {dayAndTime(m.created_at)}</p></div><button type="button" className="btn-quiet" disabled={mark.isPending} onClick={() => mark.mutate(m)}>{m.answered_at ? 'Mark as open' : 'Mark as answered'}</button></div>
        <p className="mt-3 max-w-[75ch] break-words whitespace-pre-line">{m.message}</p>
        {m.tracking_no && <p className="mt-3">Parcel <Link className="link font-mono" to={`/staff/parcels/${encodeURIComponent(m.tracking_no.replace(/[\s-]/g, '').toUpperCase())}`}>{m.tracking_no}</Link></p>}
        {m.answered_at && <p className="mt-3 font-medium text-ok">Answered by {m.answered_by}, {dayAndTime(m.answered_at)}</p>}</Box></li>)}</ul>}</Wait>
    </>
  )
}
