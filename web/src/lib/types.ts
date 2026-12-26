export type Company = { business_date: string; active_stations: number; last_day: { day: string; parcels: number; on_time: number; late: number; on_time_pct: number } | null }
export type Service = { code: string; name: string; days: number; base_paise: number; per_500g_paise: number; promised_time: string }
export type Station = { code: string; name: string; city: string; region: string; kind: 'sort_centre' | 'station'; address: string; opens: string; closes: string; map_x: number; map_y: number }
export type ScanEvent = 'PICKED_UP' | 'ARRIVED_SORT' | 'DEPARTED_SORT' | 'ARRIVED_STATION' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'DELIVERY_FAILED'
export type Scan = { event: ScanEvent; text: string; place: string; at: string }
export type Tracking = {
  tracking_no: string; status: 'booked' | 'in_transit' | 'out_for_delivery' | 'delivered' | 'cancelled'
  service: { code: string; name: string }; from_city: string; to_city: string; weight_g: number; booked_at: string
  promise_date: string; promised_time: string | null
  result: { on_time: boolean | null; confirmed: boolean; calculated_at: string | null }; scans: Scan[]
}
export type TrackingAnswer = ({ found: true } & Tracking) | { found: false; tracking_no: string }
export type Examples = { on_its_way: string | null; on_time: string | null; late: string | null }
export type Quote = { code: string; name: string; promise_date: string; promised_time: string; price: { base_paise: number; weight_paise: number; distance_paise: number; total_paise: number } }
export type Proof = { tracking_no: string; delivered_at: string; station: string; receiver: string }
