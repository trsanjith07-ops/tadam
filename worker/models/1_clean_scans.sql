SELECT DISTINCT ON (tracking_no, event_type)
       tracking_no, event_type, station_code, event_at, received_at, batch_id
FROM ops.scans
ORDER BY tracking_no, event_type, received_at, scan_id
