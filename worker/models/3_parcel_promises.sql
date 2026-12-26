SELECT j.tracking_no,
       COALESCE(d.promised_time, TIME '10:30') AS promised_time
FROM pipeline.parcel_journeys j
LEFT JOIN ops.station_code_map m  ON m.new_code = j.delivery_station
LEFT JOIN ops.delivery_promises d ON d.station_code = COALESCE(m.old_code, j.delivery_station)
                                 AND d.service_code = j.service_code
WHERE j.delivered_at IS NOT NULL
