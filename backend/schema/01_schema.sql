CREATE SCHEMA app; CREATE SCHEMA ops; CREATE SCHEMA pipeline;

-- ops: the business
CREATE TABLE ops.stations (
    station_code text PRIMARY KEY, name text NOT NULL, city text NOT NULL, region text NOT NULL,
    kind text NOT NULL CHECK (kind IN ('sort_centre','station')), address text NOT NULL,
    opens time NOT NULL, closes time NOT NULL, map_x int NOT NULL, map_y int NOT NULL,
    active boolean NOT NULL DEFAULT true);
CREATE TABLE ops.station_code_map (            -- after a merge: which old code's delivery times the new code keeps
    new_code text PRIMARY KEY REFERENCES ops.stations, old_code text NOT NULL REFERENCES ops.stations,
    created_at timestamptz NOT NULL);
CREATE TABLE ops.services (
    service_code text PRIMARY KEY, name text NOT NULL, days int NOT NULL, base_paise int NOT NULL, per_500g_paise int NOT NULL);
CREATE TABLE ops.delivery_promises (
    station_code text NOT NULL REFERENCES ops.stations, service_code text NOT NULL REFERENCES ops.services,
    promised_time time NOT NULL, PRIMARY KEY (station_code, service_code));
CREATE TABLE ops.settings_history (            -- append-only: every earlier and current value
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, setting text NOT NULL, item text NOT NULL,
    old_value text, new_value text, valid_from timestamptz NOT NULL, changed_by text NOT NULL);
CREATE TABLE ops.parcels (
    tracking_no text PRIMARY KEY, service_code text NOT NULL REFERENCES ops.services,
    origin_station text NOT NULL REFERENCES ops.stations, dest_station text NOT NULL REFERENCES ops.stations,
    weight_g int NOT NULL CHECK (weight_g BETWEEN 1 AND 30000), price_paise int NOT NULL,
    booked_at timestamptz NOT NULL, promise_date date NOT NULL,
    status text NOT NULL CHECK (status IN ('booked','in_transit','out_for_delivery','delivered','cancelled')),
    source text NOT NULL CHECK (source IN ('generated','website')));
CREATE INDEX ON ops.parcels (promise_date); CREATE INDEX ON ops.parcels (dest_station, promise_date);
CREATE TABLE ops.scans (
    scan_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, tracking_no text NOT NULL REFERENCES ops.parcels,
    station_code text NOT NULL REFERENCES ops.stations,
    event_type text NOT NULL CHECK (event_type IN ('PICKED_UP','ARRIVED_SORT','DEPARTED_SORT','ARRIVED_STATION','OUT_FOR_DELIVERY','DELIVERED','DELIVERY_FAILED')),
    event_at timestamptz NOT NULL, received_at timestamptz NOT NULL, batch_id text NOT NULL, recorded_by text NOT NULL);
CREATE INDEX ON ops.scans (tracking_no, event_at);
CREATE TABLE ops.change_log (                  -- append-only
    change_id text PRIMARY KEY, area text NOT NULL CHECK (area IN ('station','service','setting','pipeline','user')),
    target text NOT NULL, summary text NOT NULL, before_value text, after_value text,
    changed_by text NOT NULL, changed_at timestamptz NOT NULL);

-- pipeline
CREATE TABLE pipeline.steps (step text PRIMARY KEY, position int NOT NULL UNIQUE, purpose text NOT NULL);
CREATE TABLE pipeline.step_versions (          -- append-only
    step text NOT NULL REFERENCES pipeline.steps, version int NOT NULL, sql_text text NOT NULL, sha256 text NOT NULL,
    summary text NOT NULL, deployed_by text NOT NULL, deployed_at timestamptz NOT NULL, PRIMARY KEY (step, version));
CREATE TABLE pipeline.runs (
    run_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, business_date date NOT NULL,
    trigger text NOT NULL CHECK (trigger IN ('day_close','manual','setup')),
    status text NOT NULL CHECK (status IN ('queued','running','success','failed')),
    requested_by text NOT NULL, requested_at timestamptz NOT NULL, started_at timestamptz, finished_at timestamptz);
CREATE TABLE pipeline.step_runs (
    run_id bigint NOT NULL REFERENCES pipeline.runs, step text NOT NULL REFERENCES pipeline.steps, version int NOT NULL,
    status text NOT NULL CHECK (status IN ('running','success','failed','skipped')), rows_out bigint,
    started_at timestamptz, finished_at timestamptz, duration_ms int, log_text text NOT NULL DEFAULT '',
    PRIMARY KEY (run_id, step), FOREIGN KEY (step, version) REFERENCES pipeline.step_versions);
CREATE TABLE pipeline.published_results (      -- append-only: what each run published for each day
    run_id bigint NOT NULL REFERENCES pipeline.runs, day date NOT NULL, parcels int NOT NULL, on_time int NOT NULL,
    late int NOT NULL, on_time_pct numeric(5,1) NOT NULL, PRIMARY KEY (run_id, day));

-- app: people, sessions and private details. The pipeline and the reporting login cannot read this schema.
CREATE TABLE app.users (
    user_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text NOT NULL UNIQUE, full_name text NOT NULL,
    role text NOT NULL CHECK (role IN ('operations','engineer','admin')), password_hash text NOT NULL,
    active boolean NOT NULL DEFAULT true, failed_logins int NOT NULL DEFAULT 0, locked_until timestamptz);
CREATE TABLE app.sessions (
    token_sha256 text PRIMARY KEY, user_id bigint NOT NULL REFERENCES app.users, csrf_token text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL);
CREATE TABLE app.bookings (
    tracking_no text PRIMARY KEY REFERENCES ops.parcels, booking_ref text NOT NULL UNIQUE, request_key text NOT NULL UNIQUE,
    sender_name text NOT NULL, sender_phone text NOT NULL, sender_address text NOT NULL,
    receiver_name text NOT NULL, receiver_phone text NOT NULL, receiver_address text NOT NULL,
    contents text NOT NULL, note text);
CREATE TABLE app.planned_scans (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, tracking_no text NOT NULL REFERENCES ops.parcels, station_code text NOT NULL,
    event_type text NOT NULL, event_at timestamptz NOT NULL, received_at timestamptz NOT NULL, batch_id text NOT NULL);
CREATE INDEX ON app.planned_scans (event_at);
CREATE TABLE app.step_drafts (
    draft_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, step text NOT NULL, title text NOT NULL, sql_text text NOT NULL,
    author text NOT NULL, updated_at timestamptz NOT NULL);
CREATE TABLE app.help_requests (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL, contact text NOT NULL, topic text NOT NULL,
    tracking_no text, message text NOT NULL, created_at timestamptz NOT NULL, answered_by text, answered_at timestamptz);
CREATE TABLE app.company_clock (only_row boolean PRIMARY KEY DEFAULT true CHECK (only_row), business_date date NOT NULL, company_time timestamptz NOT NULL);

-- Append-only tables: a trigger refuses every UPDATE, DELETE and TRUNCATE.
CREATE FUNCTION ops.refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '%.% is append-only', TG_TABLE_SCHEMA, TG_TABLE_NAME; END $$;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['ops.settings_history','ops.change_log','pipeline.step_versions','pipeline.published_results'] LOOP
    EXECUTE format('CREATE TRIGGER append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON %s FOR EACH STATEMENT EXECUTE FUNCTION ops.refuse_change()', t);
  END LOOP; END $$;

-- Website bookings have their own number range, so the simulator's numbers never depend on them.
CREATE SEQUENCE ops.website_tracking_no START 500000001;
