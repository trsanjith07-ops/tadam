import type { Company, Examples, Proof, Quote, Service, Station, Tracking, TrackingAnswer } from './types'

export class ApiError extends Error {
  constructor(public code: string, message: string, public fields: Record<string, string> = {}) { super(message) }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api/v1${path}`, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  } catch {
    throw new ApiError('offline', 'We cannot reach Tadam. Check your internet connection and try again.')
  }
  const data = await r.json().catch(() => null)
  if (!r.ok) throw new ApiError(data?.error?.code ?? 'unavailable', data?.error?.message ?? 'Something went wrong on our side. Please try again in a minute.', data?.error?.fields)
  return data as T
}

export const api = {
  company: () => call<Company>('/company'),
  services: () => call<Service[]>('/services'),
  stations: () => call<Station[]>('/stations'),
  examples: () => call<Examples>('/track/examples'),
  track: (tracking_nos: string[]) => call<TrackingAnswer[]>('/track', { tracking_nos }),
  reference: (booking_ref: string, phone_last4: string) => call<Tracking>('/track/reference', { booking_ref, phone_last4 }),
  proof: (tracking_no: string, phone_last4: string) => call<Proof>('/proof', { tracking_no, phone_last4 }),
  quote: (from_station: string, to_station: string, weight_g: number) => call<Quote[]>('/quote', { from_station, to_station, weight_g }),
  help: (body: Record<string, string>) => call<{ saved: boolean }>('/help-requests', body),
}
