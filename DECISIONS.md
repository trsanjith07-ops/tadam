# Decisions

Where the build differs from TADAM_WEBSITE.md, or fills a gap in it.

| Topic | Decision | Why |
| --- | --- | --- |
| Folder | `C:\samiksha-work\tadam` | This computer has no D: drive. |
| Docker | `Dockerfile` and `docker-compose.yml` are written but **not run yet** | Docker is not installed on this computer. Here the site runs with a private PostgreSQL 16 in `.local/`, on the same ports. |
| psycopg | Locally in its Python mode, with PostgreSQL's own libpq | Windows application control blocks the compiled driver file. The policy was not changed. Docker uses the compiled driver. |
| Small database | `SEED_DAYS=14` in the local `.env` for stage 1 | The plan asks for a small database first. Stage 2 uses all 57 days. |
| Seed days | The 57 finished days include 4 January 2027 | The company date starts at 22:00, when that day's deliveries are finished. |
| Website bookings | Numbers start at TDM500000001 | So simulator numbers never depend on bookings made on the site. |
| Active stations | Counts delivery stations (12), not the 2 sort centres | People can visit only stations. |
| Booking date | A price shows dates counted from the next company day | Section 7.1: a booking is picked up on the next company day. |
| Desktop tracking | The overview line is pink, the list below is plain | One pink line for each screen (3.2). On phones the list is the pink line. |
| Photo overlay | The `forest` overlay fades out over the photo | White text needs 4.5:1, and a hard edge would cut the photo. No other gradients. |
| Drawings | Cardboard and sun colours are added inside illustrations only | They match the photos. The interface uses only the listed colours. |
| Phone digits | 5 wrong tries lock for 5 minutes, for the address and for the parcel | Section 9 gives the number of tries, not the time. |
| API documentation page | `/api/docs` is off until stage 3 | FastAPI's page loads scripts from a CDN. We will serve those files ourselves. |
