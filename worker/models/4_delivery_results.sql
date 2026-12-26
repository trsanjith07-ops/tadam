SELECT j.tracking_no, j.delivery_station, j.service_code, j.promise_date, j.delivered_at, p.promised_time,
       (j.promise_date + p.promised_time) AT TIME ZONE 'Asia/Kolkata' AS promised_at,
       j.delivered_at <= (j.promise_date + p.promised_time) AT TIME ZONE 'Asia/Kolkata' AS on_time
FROM pipeline.parcel_journeys j
JOIN pipeline.parcel_promises p ON p.tracking_no = j.tracking_no
