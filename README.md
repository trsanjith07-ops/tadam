# Tadam

The website of a parcel company in Chennai: customers get a price, book, print a label and follow every scan. Staff see on-time results, look after stations, and run and change the pipeline that calculates them. தடம் (tadam) is Tamil for "track" or "trail".

**Demo company, synthetic data.** No real parcel is moved and no money is taken.

![The home page](docs/home.png)

## Start with Docker

This is the main way to start. You need Docker Desktop, and nothing else.

    copy .env.example .env
    docker compose up --build

The first start builds the images and fills the database, which takes a few minutes. Later starts take seconds and keep the data. Then open http://127.0.0.1:8030. Stop with Ctrl+C or `docker compose down`.

## Start without Docker (Windows)

For a computer that cannot run Docker. PostgreSQL 16, Python 3.12 and all packages stay inside the project folder, in `.local` and `.venv`. Neither is in Git.

What has to be there first: Node 22 or newer, PostgreSQL 16 programs in `.local\pg\package\native` (for example from the npm package `@embedded-postgres/windows-x64`), and the Python packages (`uv sync`).

    copy .env.example .env
    cd web; npm ci; npm run build; cd ..
    scripts\local-db.ps1 start

`local-db.ps1` keeps running. Open a new window for each of the next programs:

    scripts\local-python.ps1 -m backend.setup      # once, fills the database, about a minute
    scripts\local-python.ps1 -m backend.main       # the site, http://127.0.0.1:8030
    scripts\local-python.ps1 -m worker.main        # builds the pipeline runs

If PowerShell refuses scripts, put `powershell -ExecutionPolicy Bypass -File` in front. API documentation: http://127.0.0.1:8030/api/docs

## Demo users

Log in at http://127.0.0.1:8030/staff/login. The passwords are in your `.env`.

| Name | Email | Role | Password in `.env` |
| --- | --- | --- | --- |
| Meera Nair | meera@tadam.example | Operations: stations, scans, messages, closing the day | `STAFF_PASSWORD_MEERA` |
| Arun Prakash | arun@tadam.example | Engineer: pipeline runs, drafts, deployments | `STAFF_PASSWORD_ARUN` |
| Farah Khan | farah@tadam.example | Admin: everything, also prices and users | `STAFF_PASSWORD_FARAH` |

They are created on the first start. Changing `.env` later does not change them; an admin can set a new password in Settings.

## A walk in 5 minutes

1. On Home, choose one of the example parcels under the tracking box and look at its scans.
2. Send a parcel: any two stations, 2.3 kg, invented names, a number such as 90000 11111. Note the tracking number and print the label.
3. Log in as Meera. Look at the dashboard, then choose **Close the day** and watch the five steps run. Your parcel is now on its way. Close one more day, and it is delivered.
4. As Meera, open **Stations** and merge two stations in Chennai. Close the day again.
5. Log in as Arun. Open **Pipeline**, look at a step, its versions and its drafts, check one, and run the pipeline. **Changes** shows who did what.

## Start again

With Docker, `docker compose down -v` deletes all demo data. Without Docker, stop the three programs and delete the folder `.local\pgdata`, then start as above.

## Tests

The database has to run. The tests use their own databases and leave the demo data alone.

    scripts\local-python.ps1 -m pytest     # API, roles, pipeline, database logins
    cd web
    npm test                               # small functions of the pages
    npx playwright install chromium        # once
    npm run e2e                            # real browser: the whole story, every page at 4 widths, accessibility

## Reporting

`tadam_reader` can read and never write. Password: `TADAM_READER_PASSWORD`. Host 127.0.0.1, port 5440, database `tadam`. It cannot see the schema `app`, which holds names, phones, addresses and users.

| Table | Content |
| --- | --- |
| `pipeline.daily_on_time` | One row for each day: parcels, on time, late, percentage |
| `pipeline.delivery_results` | One row for each delivered parcel, with the promise and the result |
| `pipeline.parcel_promises`, `parcel_journeys`, `clean_scans` | The steps before it |
| `pipeline.published_results` | What each run published for each day. Never changed |
| `pipeline.runs`, `step_runs`, `step_versions` | Runs, their steps, and every version of the SQL |
| `ops.parcels`, `scans`, `stations`, `services`, `delivery_promises`, `station_code_map`, `station_merges` | The business |
| `ops.change_log`, `ops.settings_history` | Who changed what, and every earlier value |

## Monitoring

Optional. [FAULTLINE](https://github.com/t-r-samiksha/FaultLine) can watch the on-time number with `tadam_reader`, and prove which changes broke it. How it is connected: [monitoring/README.md](monitoring/README.md). A demo in 6 minutes: [DEMO.md](DEMO.md).

## How it is built

React, TypeScript and Tailwind in `web`. FastAPI and psycopg in `backend`, with all SQL written by hand. The worker in `worker` builds five tables from `worker/models`. PostgreSQL 16 holds everything. Where the build differs from the plan (TADAM_WEBSITE.md), the reason is in DECISIONS.md.

## AI help

This site was built with AI help: Claude Code with the model Claude Opus 5.6, and its skills frontend-design and dataviz. The plan was given by the owner.

Photos, fonts and drawings are in CREDITS.md, software licences in LICENSES.md.
