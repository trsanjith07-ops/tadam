# Tadam

Website of a parcel company in Chennai. **Demo company, synthetic data.** தடம் is Tamil for "track" or "trail".

Stage 1 of 6 is built: the design system, Home and Track on a real database. Links to pages of later stages show the "wrong place" page for now.

## Start with Docker (not tested yet, see DECISIONS.md)

    copy .env.example .env
    docker compose up --build

Then open http://127.0.0.1:8030. `docker compose down -v` deletes the demo data.

## Start without Docker (this computer)

    scripts\local-db.ps1 start
    scripts\local-python.ps1 -m backend.setup
    scripts\local-python.ps1 -m backend.main

Build the pages first with `npm ci` and `npm run build` in `web`. PostgreSQL and Python live in `.local` and `.venv`, and nothing is installed in Windows.

## Tests

With the site running: `scripts\local-python.ps1 -m pytest`

## AI help

Built with AI help: Claude Code (Claude Opus 5.6) with the frontend-design skill.

Credits are in CREDITS.md, licences in LICENSES.md.
