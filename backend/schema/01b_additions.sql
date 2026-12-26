-- Small additions to the planned schema. The reasons are in DECISIONS.md.
CREATE TABLE ops.station_merges (            -- where the parcels of each closed station go now
    old_code text PRIMARY KEY REFERENCES ops.stations, new_code text NOT NULL REFERENCES ops.stations,
    merged_at timestamptz NOT NULL);
CREATE SEQUENCE ops.change_no;
CREATE UNIQUE INDEX one_open_run ON pipeline.runs ((true)) WHERE status IN ('queued', 'running');
CREATE INDEX ON app.planned_scans (tracking_no);
CREATE INDEX ON app.bookings (sender_phone); CREATE INDEX ON app.bookings (receiver_phone);
CREATE INDEX ON ops.scans (station_code, event_at);
