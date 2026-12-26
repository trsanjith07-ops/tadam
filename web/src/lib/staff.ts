import { useQuery } from '@tanstack/react-query'
import { ApiError } from './api'

export type Role = 'operations' | 'engineer' | 'admin'
export type Me = { name: string; role: Role; email: string; csrf_token: string }
export type Paged<T> = { total: number; page: number; pages: number; rows: T[] }
export type Day = { day: string; parcels: number; on_time: number; late: number; on_time_pct: number; first_published?: number | null }
export type RunStep = { step: string; position: number; version: number | null; status: 'waiting' | 'running' | 'success' | 'failed' | 'skipped'; rows_out: number | null; duration_ms: number | null; log: string }
export type RunRow = { id: number; business_date: string; trigger: 'day_close' | 'manual' | 'setup'; status: 'queued' | 'running' | 'success' | 'failed'; requested_by: string; requested_at: string; duration_ms: number | null }
export type Run = RunRow & { steps: RunStep[]; published: Day | null }
export type DashboardData = { business_date: string; last_day: Day | null; usual: { on_time_pct: number; weeks: number } | null; lower_than_usual: boolean; days: Day[]; late_by_station: { code: string; name: string; city: string; parcels: number; late: number }[]; last_run: Run | null }
export type ParcelRow = { tracking_no: string; service: string; origin: string; dest: string; promise_date: string; status: string; result: string }
export type StaffScan = { id: number; event: string; text: string; station: string; station_name: string; event_at: string; received_at: string; batch_id: string; recorded_by: string }
export type Parcel = {
  tracking_no: string; service_code: string; service_name: string; origin_station: string; origin_name: string; origin_city: string; dest_station: string; dest_name: string; dest_city: string
  weight_g: number; price_paise: number; booked_at: string; promise_date: string; status: string; source: string; booking_ref: string; contents: string; note: string | null
  sender_name: string; sender_phone: string; sender_address: string; receiver_name: string; receiver_phone: string; receiver_address: string
  scans: StaffScan[]; result: { delivery_station: string; promised_time: string; promised_at: string; delivered_at: string; on_time: boolean } | null; next_scans: { event: string; text: string }[]; company_time: string
}
export type StationRow = { code: string; name: string; city: string; region: string; kind: 'station' | 'sort_centre'; active: boolean; opens: string; closes: string; last_day: number; late: number; merged_into: string | null }
export type StationFull = StationRow & { address: string; merged_from: string[]; times_from: string; promised_times: { service: string; name: string; time: string }[]; volume: { day: string; parcels: number; late: number }[] }
export type MergePlan = { first: { code: string; name: string }; second: { code: string; name: string }; city: string; opens: string; closes: string; promised_times: Record<string, string>; parcels_on_the_way: number; parcels_last_day: number }
export type StepNow = { step: string; position: number; purpose: string; version: number; summary: string; deployed_by: string; deployed_at: string }
export type Version = { version: number; sql_text: string; sha256: string; summary: string; deployed_by: string; deployed_at: string }
export type Draft = { id: number; title: string; sql_text: string; author: string; updated_at: string }
export type StepFull = { step: string; position: number; purpose: string; versions: Version[]; drafts: Draft[] }
export type Tried = { ok: boolean; message: string; columns: { name: string; type: string }[]; rows: unknown[][] }
export type Change = { id: string; area: string; target: string; summary: string; before: string | null; after: string | null; changed_by: string; changed_at: string }
export type Message = { id: number; name: string; contact: string; topic: string; tracking_no: string | null; message: string; created_at: string; answered_by: string | null; answered_at: string | null }
export type User = { id: number; name: string; email: string; role: Role; active: boolean }

let csrf = ''
export const remember = (me: Me) => { csrf = me.csrf_token; return me }

export async function staff<T>(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api/v1/staff${path}`, { method, headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(method !== 'GET' && { 'X-CSRF-Token': csrf }) }, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new ApiError('offline', 'We cannot reach Tadam. Check your connection and try again.')
  }
  const data = await r.json().catch(() => null)
  if (r.ok) return data as T
  if (r.status === 401 && path !== '/login') dispatchEvent(new Event('tadam-logged-out'))
  throw new ApiError(data?.error?.code ?? 'unavailable', data?.error?.message ?? 'Something went wrong on our side. Please try again in a minute.', data?.error?.fields)
}

export const useStaff = <T>(path: string, options: { enabled?: boolean; every?: (d: T | undefined) => number | false } = {}) =>
  useQuery({ queryKey: ['staff', path], queryFn: () => staff<T>('GET', path), enabled: options.enabled, refetchInterval: options.every ? (q) => options.every!(q.state.data as T | undefined) : false, staleTime: 5_000 })
export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => staff<Me>('GET', '/me').then(remember).catch((e) => { if (e instanceof ApiError && e.code === 'not_logged_in') return null; throw e }), staleTime: 60_000 })

export const isOpen = (r: { status: string } | null | undefined) => r?.status === 'queued' || r?.status === 'running'
export const percent = (n: number) => `${n.toFixed(1)}%`
export const stepName = (s: string) => s.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase())
export const seconds = (ms: number | null) => (ms === null ? '' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`)
export const triggers = { day_close: 'Day closed', manual: 'Run by hand', setup: 'First setup' } as const
export const roles: Record<Role, string> = { operations: 'Operations', engineer: 'Engineer', admin: 'Admin' }

export type DiffLine = { kind: ' ' | '-' | '+'; text: string }
/** The difference between two texts, line by line (longest common part). */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split('\n'), b = after.split('\n')
  const len = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i]![j] = a[i] === b[j] ? len[i + 1]![j + 1]! + 1 : Math.max(len[i + 1]![j]!, len[i]![j + 1]!)
  const out: DiffLine[] = []
  let i = 0, j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { out.push({ kind: ' ', text: a[i]! }); i++; j++ }
    else if (i < a.length && (j >= b.length || len[i + 1]![j]! >= len[i]![j + 1]!)) out.push({ kind: '-', text: a[i++]! })
    else out.push({ kind: '+', text: b[j++]! })
  }
  return out
}
