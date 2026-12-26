SELECT j.tracking_no,
       COALESCE(d.promised_time, TIME '10:30') AS promised_time
FROM pipeline.parcel_journeys j
LEFT JOIN ops.delivery_promises d ON d.station_code = j.delivery_station
                                 AND d.service_code = j.service_code
WHERE j.delivered_at IS NOT NULL
