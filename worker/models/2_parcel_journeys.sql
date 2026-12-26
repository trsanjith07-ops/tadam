SELECT c.tracking_no, p.service_code, p.promise_date,
       max(c.station_code) FILTER (WHERE c.event_type = 'DELIVERED')         AS delivery_station,
       max(c.event_at)     FILTER (WHERE c.event_type = 'PICKED_UP')         AS picked_up_at,
       max(c.event_at)     FILTER (WHERE c.event_type = 'DEPARTED_SORT')     AS left_sort_at,
       max(c.event_at)     FILTER (WHERE c.event_type = 'OUT_FOR_DELIVERY')  AS out_for_delivery_at,
       max(c.event_at)     FILTER (WHERE c.event_type = 'DELIVERED')         AS delivered_at
FROM pipeline.clean_scans c
JOIN ops.parcels p ON p.tracking_no = c.tracking_no
GROUP BY c.tracking_no, p.service_code, p.promise_date
