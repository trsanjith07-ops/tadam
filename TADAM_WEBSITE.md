# Tadam: complete build plan for the website

This file is the full task. You need no other information. Read it completely before you write code, and read the matching section again before each stage.

## 1. What you are building

**Tadam** (தடம், Tamil for "track" or "trail") is a parcel company in Chennai that delivers across India. Build its real, working website:

- a **public site** where people track, price, book and print a label for a parcel;
- a **staff area** where the company runs its stations, parcels and data pipeline.

It must look and feel like the site of a large, established courier company, and everything on it must work.

The company, its people and its data are invented. The footer of every page says, in small text: **"Demo company, synthetic data"**.

### Rules

1. **Everything works.** Every button, link, form and number uses the database. No fixed numbers, dead links, "coming soon" or fake loading.
2. **Original brand.** Do not use or imitate the logo, colours, texts, icons or page layouts of any real courier. Never show a real company's name.
3. **Nothing invented to impress:** no customer reviews, awards, partner logos, ratings or "10 million parcels". Counts on the public site come from the database.
4. **Zero cost.** Free tools only. No accounts, paid services, trackers or cookies for advertising.
5. Everything listens on 127.0.0.1 only. Use port **8030** for the site and **5440** for the database. If other projects run on this computer, never touch their files, containers or databases.
6. Passwords only in `.env`, which is never committed. `.env.example` holds demo values "for local use only".
7. Small commits with the Git name already configured, no co-author lines. Do not push until the owner gives you a repository. Say in the README that the site was built with AI help, and list which tools.
8. If something here cannot work, choose the simplest correct solution, write it in `DECISIONS.md`, and tell the owner. Never hide a problem.
9. Use the `frontend-design` skill for design work, if it is installed.

### When to stop and ask

Stop **once**: after stage 1 (design system, Home and Track, with real screenshots at desktop and phone size). Wait for the owner's OK on the look. After that, build all stages without asking.

## 2. Technology

| Part | Choice |
| --- | --- |
| Frontend | React, Vite, TypeScript (strict), Tailwind CSS, React Router, TanStack Query, Motion for animation, Recharts for charts, Lucide for simple interface icons |
| Backend | Python 3.12, FastAPI, Pydantic, psycopg 3, argon2-cffi, uvicorn |
| Pipeline worker | A separate Python process with its own database login |
| Database | PostgreSQL 16 |
| Label and barcode | Drawn as SVG on our side (Code 128 for the tracking number) |
| Tests | pytest, Vitest, Playwright |
| Start | Docker Compose: `docker compose up --build`, then http://127.0.0.1:8030 |

No ORM, no state library, no component kit. Record exact versions in lock files and every licence in `LICENSES.md`.

```mermaid
flowchart LR
    B["Browser"] --> W["web: React site and FastAPI<br/>127.0.0.1:8030"]
    W --> D[("PostgreSQL<br/>app, ops, pipeline")]
    K["worker: runs the pipeline"] --> D
    W -- "adds a run to the queue" --> D
    R["Reporting login<br/>read-only"] -.-> D
```

### Folders

```text
tadam/
├── README.md  LICENSES.md  CREDITS.md  DECISIONS.md
├── docker-compose.yml  Dockerfile  .env.example
├── backend/
│   ├── main.py               # app, security headers, serves the built site
│   ├── settings.py  db.py  clock.py  security.py  errors.py
│   ├── api/                  # one file for each group in section 8
│   ├── services/             # pricing.py booking.py tracking.py stations.py simulator.py label.py
│   └── schema/               # 01_schema.sql 02_roles.sql 03_seed.sql
├── worker/
│   ├── main.py               # takes queued runs, one at a time
│   ├── runner.py             # builds the five steps
│   └── models/               # 1_clean_scans.sql ... 5_daily_on_time.sql
├── web/src/
│   ├── design/               # tokens.css, type, motion settings
│   ├── components/           # Header, MegaMenu, Footer, Hero, TrackBox, TrailLine, Timeline, ...
│   ├── pages/public/  pages/staff/
│   ├── lib/                  # api.ts, format.ts, types.ts
│   └── assets/               # logo, illustrations, photos
└── tests/
```

## 3. Design

### 3.1 The feeling

A big, calm, trustworthy courier company: a solid coloured header with clear menus, a large full-width photo with the headline on it, a prominent tracking box with tabs, generous white space, large light headings, and simple rows of services. Confident, never playful. It must not look like a student project, a software start-up or a template.

### 3.2 The idea that makes it ours: the trail

**One pink line runs through the site.** It is Tadam's trail.

- It is part of the logo: the line passes under the word and ends in a dot.
- On Home it starts under the hero photo, runs down the page as you scroll, bends around the sections and ends at the footer.
- On Track it is the parcel's route and timeline. Each scan is a mark on the line.
- In booking it is the progress line. In the staff area it is the main line of the chart.

Use it with restraint: one line for each screen, always meaning "the parcel's way", never decoration around boxes.

### 3.3 Colours

| Name | Value | Use |
| --- | --- | --- |
| `forest` | `#0B3B34` | Header, footer, dark sections |
| `forest-deep` | `#072A25` | Top utility bar, menus |
| `trail` | `#C81E63` | The line, main buttons, links, active tab |
| `trail-dark` | `#A3164F` | Hover and pressed |
| `trail-light` | `#FF9CC0` | Pink text and the line on dark green |
| `trail-tint` | `#FBE9F0` | Selected rows, soft highlights |
| `ink` | `#14211E` | Text |
| `muted` | `#52625D` | Secondary text |
| `mist` | `#F3F6F4` | Page sections and staff background |
| `line` | `#D5DEDA` | Borders |
| `ok` / `ok-tint` | `#0F7A4B` / `#E6F4EC` | On time, success |
| `late` / `late-tint` | `#9A5200` / `#FDF0DC` | Late, warning |
| `bad` / `bad-tint` | `#B3261E` / `#FCEBE9` | Errors, failed |

These text pairs reach at least 4.5:1: white on `forest` and `trail`, `trail` on white, `mist` and `trail-tint`, `ink` and `muted` on white and `mist`, and each status colour on its tint. Do not put `trail` text on `forest`; use `trail-light`. A status always has a word, never colour alone.

### 3.4 Type

- **Anek Latin**, with **Anek Tamil** for தடம். Both are open source (SIL OFL). Download the files, serve them from the site, and use no font CDN.
- Headings: weight 300 to 400 for large ones, sentence case. Hero 64 px desktop and 38 px phone, page titles 48/34, section titles 36/28, small titles 22.
- Text 17 px with 1.6 line height, never under 14 px. Staff area 15 px.
- Numbers in tables use tabular figures. Tracking numbers use **Spline Sans Mono** (OFL).

### 3.5 Layout

- Content width 1200 px, 24 px side space (16 on phones), 12 columns, spacing in steps of 8. Sections have 96 px above and below, 56 on phones.
- Corners 4 px for buttons and fields, 8 px for panels. Almost no shadows. Separate with space and thin lines, not with boxes in boxes.
- Avoid: gradients, glowing shapes, glass effects, emoji, rows of identical icon cards, centred text everywhere, numbers like 01 02 03 as decoration.

### 3.6 Header and footer

**Utility bar** (36 px, `forest-deep`): left "Chennai · company date {date}"; right Help, Locations, Staff login.
**Main bar** (76 px, `forest`): logo, menus **Send**, **Track**, **Services**, **Company**, then a small tracking field and a "Send a parcel" button.
Menus open a full-width panel on hover, click and keyboard, with a short sentence on the left and links in two columns. Escape closes it. The header stays at the top and becomes 60 px after scrolling. On phones: logo, search icon, and a full-screen menu.
**Footer** (`forest`): four columns of real links, the logo with தடம், and "Demo company, synthetic data".
**Help button:** fixed at the bottom right, opens a side panel with search over the help articles and a contact form. It is not a chatbot, and it never says that a person is waiting.

### 3.7 Logo

The word "tadam" in Anek Latin, weight 600, lower case, slightly wide. The trail starts under the first "t", runs under the word and rises into a filled dot after the "m". Draw it as SVG in three versions: on white, on green, and a small icon (the letter t with the line and dot) for the browser tab.

### 3.8 Photos and illustrations

Use 6 to 8 good photos with a free licence that allows this use (Unsplash, Pexels or Pixabay). Download them, store them as WebP and AVIF in two sizes, and list author, link and licence in `CREDITS.md`. No visible brand, logo, uniform or readable plate of a real company. Never present people in photos as named staff or customers.

| Place | Look for |
| --- | --- |
| Home hero | A person at home or in a small shop packing or receiving a parcel, warm daylight, calm space on the left for text |
| Track hero | A person looking at a phone or laptop, soft background |
| Send hero | Hands closing a cardboard box on a table |
| Services | A sorting hall or shelves with parcels; an Indian street in the morning; a van without any name |
| Locations hero | A city street in India |
| About | Chennai |

Put a `forest` overlay over the text side, so white text always has 4.5:1. If good photos cannot be downloaded, draw full-width scenes in SVG in the brand colours and tell the owner. Never leave grey placeholders.

Draw our own SVG illustrations for services, empty states and the network map. The map shows cities as dots joined by lines. **Never draw a country outline or borders.**

### 3.9 Movement

- The trail on Home draws itself with the scroll position. On Track it draws once, about 900 ms, and the parcel dot stops at the newest scan.
- Menus 160 ms, panels 220 ms, hover 120 ms. Nothing bounces or loops, except a slow pulse on the newest scan of a parcel on its way.
- With "reduce motion" everything appears at once. Animate only transform, opacity and line length.

### 3.10 States

Design every state: loading (quiet grey shapes in the size of the content), empty (one sentence and one action), error (what happened and what to do), and offline. Forms check on leaving a field and on sending, put the message under the field, keep what was typed, and move the focus to the first problem.

## 4. Public pages

Write in plain, friendly English. Short sentences, no slogans.

### 4.1 Home `/`

1. **Hero**, 620 px high, photo. Heading: "Know where it is. Know when it arrives." Text: "Send parcels across India and follow every scan on the way."
2. **Tracking box**, white, overlapping the lower edge of the photo. Tabs: **Track** (field "Tracking number", button "Track"), **Price** (from, to, weight, button "See prices"), **Send** (from, to, button "Start booking"). The active tab has a pink line under it.
3. **Three services** as large rows with an illustration, delivery time, one sentence and "from ₹…" out of the database.
4. **How a parcel travels:** the trail bends through five moments: picked up, sorted, on the road, at your station, delivered. One short sentence each.
5. **Today at Tadam:** real figures of the last finished day: parcels delivered, delivered on time, active stations. With the date and "Calculated every evening from delivery scans".
6. **Network map** and link to Locations.
7. **Help:** the four most useful questions.

### 4.2 Track `/track` and `/track/:trackingNo`

- Photo hero, then tabs: **Tracking number** (up to 10 numbers, one on each line), **Booking reference** (reference and last 4 digits of the sender's phone), **Proof of delivery** (tracking number and last 4 digits of the receiver's phone).
- **Result:** the status in large words ("Out for delivery", "Delivered on time", "Delivered late"), the promised day and time, from and to (cities only), service, weight.
- **The trail:** vertical on phones, horizontal overview with a vertical list of scans on desktop. Each scan: words, place, date and time.
- **Late or on time comes from the pipeline table `delivery_results`.** The page shows "Promised by {promised_time}" from the same row. Before the evening run it says "Delivered. The result is confirmed tonight."
- Several numbers give a compact list that opens to details. Unknown number: "We cannot find TDM… Check the number on your receipt."
- "Copy link" and "Print". Example numbers for visitors come from a query, never from fixed text.
- Never show names, phone numbers, addresses or staff names here.

### 4.3 Send `/send`

Four steps on the trail: **Route and parcel → Service → Details → Check and book.**
1. From and to: city, then station area. Weight (0.1 to 30 kg), size (optional), contents from a list. Not allowed: batteries alone, liquids over 1 l, cash, weapons.
2. The three services with price and promised date and time, for this route. Price details can be opened.
3. Sender and receiver: name, phone (Indian mobile number), address, note. Say that details are used only for this parcel.
4. Summary, "Pay at pickup", agreement to the rules, button "Book parcel".

**Confirmation:** tracking number, booking reference, what happens next, "Print label" (`/label/:trackingNo`, A6, own barcode, receiver details, opened only with the booking reference), and "Track this parcel". A booking can be cancelled with the reference until pickup. Going back keeps the data. A double click never books twice.

### 4.4 The other pages

| Page | Content |
| --- | --- |
| Services `/services` | The three services compared in a clear table, with times, prices and limits, then packing advice with own drawings |
| Prices `/prices` | The price form as a full page, with the way the price is built |
| Locations `/locations` | Map and list of active stations, search by city, opening hours, "open now" by the real time in India. `/locations/:code` for each one. A merged station shows "Now part of {name}" |
| Help `/help`, `/help/:slug` | 12 written articles in 4 groups (tracking, sending, delivery, problems), with search. Contact form that saves a message for staff |
| About `/about` | What the name means, how the network works, and a clear note that this is a demo company |
| Privacy, Terms, Accessibility | Short and true for this site |
| 404 | The trail that ends in the wrong place, with tracking field |

## 5. Staff area

Own layout: slim `forest` side menu, `mist` background, white panels, dense but calm. Works from 360 px width. The same type, colours and trail.

| Page | Content | Roles |
| --- | --- | --- |
| Login `/staff/login` | Email and password. After 5 wrong tries, wait 5 minutes | |
| Dashboard `/staff` | On-time percentage of the last day, large; usual value for this weekday; parcels, late parcels; 8-week chart with the trail; late parcels by station; last run. If the number is at least 4 points under the usual one, show a clear notice: "On-time delivery is lower than usual" with both numbers and whether every pipeline step finished. It does not guess a reason | all |
| Parcels `/staff/parcels` | Search by number, reference or phone; filters for date, station, service, status, late; 50 for each page; CSV export | all |
| Parcel `/staff/parcels/:no` | All details, scans, the pipeline's result, "Add scan" | all; adding: operations, admin |
| Stations `/staff/stations`, `/:code` | List, details, opening hours, promised times, volume | all; editing: operations, admin |
| Merge `/staff/stations/merge` | Pick two stations, see what will change, new code and name, confirm by typing the new code | operations, admin |
| Pipeline `/staff/pipeline` | The five steps joined by the trail, state and version of each, "Run now", runs | all; run: engineer, admin |
| Run `/staff/pipeline/runs/:id` | Every step with time, rows, version, log and error | all |
| Step `/staff/pipeline/steps/:step` | Purpose, current SQL, versions with author and reason, difference between two versions, drafts, "Check", "Deploy" | all; drafts and deploy: engineer, admin |
| Changes `/staff/changes` | Who changed what, when, before and after; filters | all |
| Messages `/staff/messages` | Help requests, mark as answered | operations, admin |
| Settings `/staff/settings` | Service prices and days, users and roles, company date, **Close the day** | admin; close the day: operations, admin |

Every important action has a confirmation that says exactly what will change, and is written to the change log in the same transaction.

## 6. Database

This schema was run on PostgreSQL 16 together with the pipeline below. Tables marked append-only are never updated or deleted; enforce it with a trigger.

```sql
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
```

### Logins

| Login | Rights |
| --- | --- |
| `tadam_app` | The website: reads everything, writes `app` and `ops`, adds runs, versions and changes |
| `tadam_pipeline` | The worker: reads `ops`, owns the five result tables, writes `runs`, `step_runs` and `published_results`. No access to `app` |
| `tadam_reader` | Reporting: `SELECT` on `ops` and `pipeline`, including tables made later. No access to `app`, and no write anywhere |

Test all three: the pipeline login cannot read `app`, and the reader cannot write or read `app`.

## 7. How the company's data works

### 7.1 The company date

The site does not use today's date for the business. It has its own **company date**, so every demonstration gives the same numbers.

- Seed with 57 finished days. The company date starts at **4 January 2027**, time zone Asia/Kolkata.
- `clock.py` gives the company time. On each company date it starts at 22:00, when all deliveries of that day are finished, and **every recorded action moves it on by at least one minute**. It never goes back. Use it for bookings, changes, versions and runs.
- **Close the day** moves to the next date, adds all scans of that day, and starts a pipeline run. Do it in one transaction, and never twice at the same time.
- A booking made on the site is picked up on the next company day and then travels by itself with each day that is closed.

### 7.2 Synthetic parcels

`simulator.py`, with a fixed random seed for each date, so that the same date always gives the same parcels:

- about 1,200 parcels for each promised day: Sunrise 25%, Day 40%, Saver 35%;
- when a parcel is created, write its whole planned way to `app.planned_scans`. Closing a day moves the scans up to that evening to `ops.scans`;
- events: PICKED_UP 17:00 at the origin, ARRIVED_SORT 21:00, DEPARTED_SORT 02:00 on the delivery day, ARRIVED_STATION 05:30, OUT_FOR_DELIVERY 30 to 150 minutes before delivery but not before 06:30, DELIVERED;
- sort centre: the one of the destination's region (SCS for South, SNG for West and North);
- 2.5% to 4.5% of each day's parcels arrive 5 to 100 minutes late. All others arrive between 09:00 (Sunrise 07:30) and 2 minutes before the promise;
- `received_at` is 1 to 90 seconds after `event_at`. 1% of the scans are sent twice, 20 minutes later;
- **after a merge**, scans at the two old stations use the new code when they are moved to `ops.scans`. Scans that already exist never change;
- names, phones and addresses are invented. Use phone numbers of the form 90000 xxxxx.

Seed all days with COPY. The first start must finish in under 2 minutes on a normal laptop, and a second start must not seed again.

### 7.3 Stations

| Code | Name | City | Region | Kind | Map x, y (view box 800 × 1100) |
| --- | --- | --- | --- | --- | --- |
| SCS | Chennai Sort Centre | Chennai | South | sort centre | 610, 780 |
| SNG | Nagpur Sort Centre | Nagpur | West | sort centre | 430, 470 |
| GDY | Guindy | Chennai | South | station | 560, 850 |
| VLC | Velachery | Chennai | South | station | 590, 880 |
| ANN | Anna Nagar | Chennai | South | station | 545, 815 |
| PLM | Peelamedu | Coimbatore | South | station | 370, 950 |
| KKN | KK Nagar | Madurai | South | station | 440, 1020 |
| KOR | Koramangala | Bengaluru | South | station | 410, 850 |
| HEB | Hebbal | Bengaluru | South | station | 400, 815 |
| KUK | Kukatpally | Hyderabad | South | station | 460, 640 |
| EDP | Edappally | Kochi | South | station | 335, 1015 |
| AND | Andheri | Mumbai | West | station | 170, 560 |
| KTH | Kothrud | Pune | West | station | 235, 605 |
| OKH | Okhla | Delhi | North | station | 400, 140 |

Addresses are only "Station area, city". No real street numbers.

### 7.4 Services and prices

| Code | Name | Promise | Days | Base | Each 500 g after the first |
| --- | --- | --- | --- | --- | --- |
| SUNRISE | Sunrise | next day by 10:30 | 1 | ₹159 | ₹25 |
| DAY | Day | next day by 14:00 | 1 | ₹99 | ₹18 |
| SAVER | Saver | in 3 days by 20:00 | 3 | ₹59 | ₹12 |

Add ₹0 in the same city, ₹20 in the same region, ₹45 to another region. Keep money in paise as whole numbers. Every station starts with the same promised times. The price is always calculated on the server.

### 7.5 Merging two stations

Allowed only for two active stations of kind `station`, in the same city, with the same promised times for every service. The new code has 3 capital letters and was never used before.

In one transaction: create the new station; make both old ones inactive; add one row to `station_code_map` with the new code and the **first** old code, whose promised times it keeps; send planned parcels for the old stations to the new one; write **one** change log entry. Old parcels, scans and promises stay as they are. Do **not** copy promised times to the new code: the pipeline finds them through `station_code_map`.

### 7.6 The pipeline

A run builds five tables in the schema `pipeline`, in this order. Each step is one `SELECT`. The worker creates the table from it.

`1_clean_scans.sql`

```sql
SELECT DISTINCT ON (tracking_no, event_type)
       tracking_no, event_type, station_code, event_at, received_at, batch_id
FROM ops.scans
ORDER BY tracking_no, event_type, received_at, scan_id
```

`2_parcel_journeys.sql`

```sql
SELECT c.tracking_no, p.service_code, p.promise_date,
       max(c.station_code) FILTER (WHERE c.event_type = 'DELIVERED')         AS delivery_station,
       max(c.event_at)     FILTER (WHERE c.event_type = 'PICKED_UP')         AS picked_up_at,
       max(c.event_at)     FILTER (WHERE c.event_type = 'DEPARTED_SORT')     AS left_sort_at,
       max(c.event_at)     FILTER (WHERE c.event_type = 'OUT_FOR_DELIVERY')  AS out_for_delivery_at,
       max(c.event_at)     FILTER (WHERE c.event_type = 'DELIVERED')         AS delivered_at
FROM pipeline.clean_scans c
JOIN ops.parcels p ON p.tracking_no = c.tracking_no
GROUP BY c.tracking_no, p.service_code, p.promise_date
```

`3_parcel_promises.sql`

```sql
SELECT j.tracking_no,
       COALESCE(d.promised_time, TIME '10:30') AS promised_time
FROM pipeline.parcel_journeys j
LEFT JOIN ops.station_code_map m  ON m.new_code = j.delivery_station
LEFT JOIN ops.delivery_promises d ON d.station_code = COALESCE(m.old_code, j.delivery_station)
                                 AND d.service_code = j.service_code
WHERE j.delivered_at IS NOT NULL
```

`4_delivery_results.sql`

```sql
SELECT j.tracking_no, j.delivery_station, j.service_code, j.promise_date, j.delivered_at, p.promised_time,
       (j.promise_date + p.promised_time) AT TIME ZONE 'Asia/Kolkata' AS promised_at,
       j.delivered_at <= (j.promise_date + p.promised_time) AT TIME ZONE 'Asia/Kolkata' AS on_time
FROM pipeline.parcel_journeys j
JOIN pipeline.parcel_promises p ON p.tracking_no = j.tracking_no
```

`5_daily_on_time.sql`

```sql
SELECT promise_date AS day, count(*)::int AS parcels,
       (count(*) FILTER (WHERE on_time))::int     AS on_time,
       (count(*) FILTER (WHERE NOT on_time))::int AS late,
       round(100.0 * count(*) FILTER (WHERE on_time) / count(*), 1) AS on_time_pct
FROM pipeline.delivery_results
GROUP BY promise_date
```

**Rules for a run**

- The worker takes queued runs one at a time (`FOR UPDATE SKIP LOCKED`). The site shows progress by asking every second while a run is open.
- It uses the newest deployed version of each step, and records that version, rows, time and log in `step_runs`, over a second connection, so that a failure is also recorded.
- All five tables are built in one transaction. If a step fails, it and the run are `failed`, later steps are `skipped`, and the last good tables stay.
- After success it writes one row for every day to `published_results`. Earlier rows never change, so the number that was first published stays visible.
- SQL runs with the `tadam_pipeline` login, one statement only (`prepare=True` in psycopg), and a limit of 60 seconds.
- In a test with 69,000 parcels and 415,000 scans, a complete run took about 1 second.

**Changing a step:** an engineer writes a draft, presses **Check** (one `SELECT`, run with `LIMIT 20` in a transaction that is rolled back; same column names and types as now), adds a reason, and deploys. This adds a version and a change log entry. Nothing is calculated until the next run. An earlier version can be deployed again as a new version.

**Seed one draft** for `parcel_promises`, by Arun Prakash, titled "Simplify the promise lookup":

```sql
SELECT j.tracking_no,
       COALESCE(d.promised_time, TIME '10:30') AS promised_time
FROM pipeline.parcel_journeys j
LEFT JOIN ops.delivery_promises d ON d.station_code = j.delivery_station
                                 AND d.service_code = j.service_code
WHERE j.delivered_at IS NOT NULL
```

This is an ordinary team situation, not a trick. The site must not warn about it, hint at it or mention it in public text. It must only record facts.

### 7.7 Numbers to check

A test of this design with random data gave these results. Yours will differ a little.

| Situation | On time |
| --- | --- |
| Normal days | between 94.6% and 98.1% |
| Draft deployed, no merge | the same number as before |
| Guindy and Velachery merged, next day closed, original SQL | normal, 97.6% |
| Merged **and** draft deployed | 87.0%. 127 parcels counted as late although they arrived before their promised time |
| Merged, original SQL deployed again | normal, 97.6% |

Write these as automated tests, with ranges: normal days 94 to 99, both changes together 83 to 91.

### 7.8 People

| Name | Email | Role |
| --- | --- | --- |
| Meera Nair | meera@tadam.example | operations |
| Arun Prakash | arun@tadam.example | engineer |
| Farah Khan | farah@tadam.example | admin |

Their demo passwords come from `.env`. Write realistic earlier entries in the change log: at least 12 harmless ones over the 8 weeks, such as opening hours, a price, a help text and a comment in a SQL step. Each must be a real change that agrees with the stored history.

## 8. API

Base address `/api/v1`. JSON, UTF-8, times in ISO 8601 with offset, money in paise. FastAPI's own documentation is on `/api/docs`.

### 8.1 Public

| Method and path | Input | Answer |
| --- | --- | --- |
| GET `/company` | | Company date, last finished day: parcels, on_time_pct, active stations |
| GET `/services` | | Code, name, days, times, prices |
| GET `/stations` | `city` | Active stations with position, hours, address |
| GET `/stations/{code}` | | One station; for a merged one `merged_into` |
| GET `/track/{tracking_no}` | | Status, cities, service, weight, promised date and time, result, scans |
| POST `/track` | `tracking_nos` (1 to 10) | A list, with `found: false` for unknown ones |
| POST `/track/reference` | `booking_ref`, `phone_last4` | The same as one tracking result |
| POST `/proof` | `tracking_no`, `phone_last4` | Delivery time, station, short receiver name such as "R. K." |
| GET `/track/examples` | | One parcel on its way, one on time, one late |
| POST `/quote` | `from_station`, `to_station`, `weight_g` | For each service: price with its parts, promised date and time |
| POST `/bookings` | Route, service, weight, contents, sender, receiver, note, `request_key` | 201: `tracking_no`, `booking_ref`, price, promise. The same `request_key` gives the same booking |
| POST `/bookings/{tracking_no}/label` | `booking_ref` | Label data |
| POST `/bookings/{tracking_no}/cancel` | `booking_ref` | New status. 409 after pickup |
| POST `/help-requests` | Name, contact, topic, tracking number, message | 201 |
| GET `/health` | | Site, database, worker |

Example, `GET /track/TDM000069008`:

```json
{
  "tracking_no": "TDM000069008",
  "status": "delivered",
  "service": {"code": "DAY", "name": "Day"},
  "from_city": "Kochi", "to_city": "Chennai", "weight_g": 2300,
  "promise_date": "2027-01-05",
  "promised_time": "14:00",
  "result": {"on_time": true, "confirmed": true, "calculated_at": "2027-01-05T22:03:00+05:30"},
  "scans": [
    {"event": "DELIVERED", "text": "Delivered", "place": "Chennai South, Chennai", "at": "2027-01-05T10:31:00+05:30"}
  ]
}
```

`promised_time` and `on_time` come from `pipeline.delivery_results` once they exist. Before that, `promised_time` comes from the booking's service and station, and `confirmed` is false.

### 8.2 Staff

All need a session. Changes also need the header `X-CSRF-Token`.

| Method and path | Purpose | Roles |
| --- | --- | --- |
| POST `/staff/login`, POST `/staff/logout`, GET `/staff/me` | Session | |
| GET `/staff/dashboard` | Last day, usual value (median of the same weekday in earlier weeks, as first published), 8 weeks, late by station, last run | all |
| GET `/staff/parcels`, GET `/staff/parcels/{no}`, GET `/staff/parcels.csv` | Search, details, export | all |
| POST `/staff/parcels/{no}/scans` | Add a scan. Refuse an impossible order or time | operations, admin |
| GET `/staff/stations`, GET `/staff/stations/{code}` | Stations | all |
| PATCH `/staff/stations/{code}` | Hours and promised times | operations, admin |
| POST `/staff/stations/merge/preview`, POST `/staff/stations/merge` | Merge, section 7.5 | operations, admin |
| GET `/staff/pipeline`, GET `/staff/pipeline/runs`, GET `/staff/pipeline/runs/{id}` | Steps and runs | all |
| POST `/staff/pipeline/runs` | Run now. 409 if one is open | engineer, admin |
| GET `/staff/pipeline/steps/{step}` | SQL, versions, drafts | all |
| POST `/staff/pipeline/steps/{step}/drafts`, PUT and DELETE `/staff/pipeline/drafts/{id}` | Drafts | engineer, admin |
| POST `/staff/pipeline/steps/{step}/check` | Try SQL without saving | engineer, admin |
| POST `/staff/pipeline/steps/{step}/deploy` | `sql_text`, `summary`, `expected_version`. 409 if somebody deployed before | engineer, admin |
| GET `/staff/changes` | Change log | all |
| GET `/staff/messages`, PATCH `/staff/messages/{id}` | Help requests | operations, admin |
| PATCH `/staff/services/{code}` | Prices | admin |
| GET, POST `/staff/users`, PATCH `/staff/users/{id}` | Users. The last admin cannot be removed | admin |
| POST `/staff/day/close` | Next company day. 409 while a run is open | operations, admin |

### 8.3 Errors

```json
{"error": {"code": "not_found", "message": "We cannot find this tracking number.", "fields": {}}}
```

400 `bad_request`, 401 `not_logged_in`, 403 `not_allowed`, 404 `not_found`, 409 `conflict`, 422 `invalid_input` with a message for each field, 429 `too_many_tries`, 503 `unavailable`. Never return a stack trace or SQL error to the public site.

## 9. Security

- Passwords with Argon2id. Session token of 32 random bytes in a cookie: HttpOnly, SameSite=Strict, 8 hours. Store only its hash. Log out deletes it.
- Check role on the server for every staff request, not only in the menu.
- Queries always with parameters. Text from users is never put into HTML or SQL. The only SQL from a user is a step draft, and it runs with the limited pipeline login.
- Limit public lookups, quotes and bookings (60 for each minute and address), and login and phone-digit checks (5 tries).
- Headers: Content-Security-Policy without inline scripts, `nosniff`, `frame-ancestors 'none'`, a strict referrer policy. Check Host and Origin on every POST.
- No personal data in logs. CSV export protects against formulas.

## 10. Quality

- **Accessibility:** WCAG 2.2 AA. Full keyboard use, visible focus, labels, a skip link, status not by colour alone, zoom to 200%.
- **Speed:** Lighthouse 90 or more on Home for performance, accessibility and best practices, in a production build. Photos with fixed sizes, so nothing jumps.
- **Sizes to check:** 360, 768, 1280 and 1600 px. No sideways scrolling.
- Titles, descriptions, a share picture and a favicon for each public page. The staff area is `noindex`.

### Tests

1. Backend: prices, booking twice with one key, cancel, tracking privacy, roles on every staff path, merge rules, day close, clock never goes back.
2. Pipeline: the table in section 7.7, a step with an SQL error keeps the last good tables, append-only tables refuse changes, the three logins.
3. Browser: book → label → close days → delivered → result; and as staff: log in → merge → close the day → deploy the draft → run → the number falls and one parcel page changes from "on time" to "late" → deploy the earlier version → run → it recovers.
4. Compare every number on Home and Dashboard with a direct query.

## 11. Stages

| Stage | Build | Done when |
| --- | --- | --- |
| 1 | Project, tokens, logo, header, footer, Home and Track with a small real database | Screenshots at 360 and 1440 px. **Stop for the owner's OK** |
| 2 | Full schema, logins, simulator, clock, worker and pipeline | The table in section 7.7 passes |
| 3 | All other public pages, booking, label, help | Booking works from start to finish |
| 4 | Staff area | Every row in section 5 works for the right roles |
| 5 | Polish: movement, states, phone, accessibility, speed | You looked at every page at four sizes and fixed what looked weak |
| 6 | Full tests, fresh clone with one command, README | All tests pass from an empty folder |

At the end of each stage commit, and look at every new page in a real browser yourself. Ask: would a visitor believe that this is a real company? What is the weakest part? Fix that first.

### README

What Tadam is, one picture, how to start, the three demo users, a 5-minute walk through the site, how to reset (`docker compose down -v` deletes the demo data), tests, the reporting login and its tables, AI help, credits.

### Final report

What works, what does not, test results with real counts, what was not tested, and every decision that differs from this file.
