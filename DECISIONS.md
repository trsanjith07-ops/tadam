# Decisions

Where the build differs from TADAM_WEBSITE.md, or fills a gap in it.

| Topic | Decision | Why |
| --- | --- | --- |
| Folder | `C:\samiksha-work\tadam` | This computer has no D: drive. |
| Docker | `Dockerfile` and `docker-compose.yml` are written but **not run yet** | Docker is not installed on this computer. Here the site runs with a private PostgreSQL 16 in `.local/`, on the same ports. |
| psycopg | Locally in its Python mode, with PostgreSQL's own libpq | Windows application control blocks the compiled driver file. The policy was not changed. Docker uses the compiled driver. |
| Seed days | The 57 finished days include 4 January 2027 | The company date starts at 22:00, when that day's deliveries are finished. |
| Website bookings | Numbers start at TDM500000001 | So simulator numbers never depend on bookings made on the site. |
| Active stations | Counts delivery stations (12), not the 2 sort centres | People can visit only stations. |
| Booking date | A price shows dates counted from the next company day | Section 7.1: a booking is picked up on the next company day. |
| Desktop tracking | The overview line is pink, the list below is plain | One pink line for each screen (3.2). On phones the list is the pink line. |
| Photo overlay | The `forest` overlay fades out over the photo | White text needs 4.5:1, and a hard edge would cut the photo. No other gradients. |
| Drawings | Cardboard and sun colours are added inside illustrations only | They match the photos. The interface uses only the listed colours. |
| Phone digits | 5 wrong tries lock for 5 minutes, for the address and for the parcel | Section 9 gives the number of tries, not the time. |
| API documentation page | `/api/docs` shows Swagger UI from our own files | FastAPI's page loads scripts from a CDN, and the plan allows none. |
| Commits | Each stage is saved as a Git tag (`stage-1` to `stage-6`) on a file snapshot, not as a commit | Git has no name and email on this computer, and the plan says to use the configured one. The tags become normal commits as soon as it is set. |
| Extra table `ops.station_merges` | Closed station, new station, time | `station_code_map` keeps only the first old code (7.5). Without this table nobody could know where the second station went, for example for "Now part of ...". |
| Extra index and sequences | `one_open_run`, `ops.change_no`, `ops.website_tracking_no` | The database itself allows only one open run, and numbers stay unique when two people save at once. |
| Later days | The simulator always starts from the 12 first stations and then uses the code that is valid today | So a merge does not change which parcels exist, and results before and after can be compared. |
| Change log areas | Closing a day is logged as `setting`. Runs, scans, messages and drafts are not in the change log | The schema allows five areas. A run and a scan already store who and when. |
| Several fields at once | One change log entry for each changed value | Before and after stay readable. |
| Promised times after a merge | Changing them for the new station writes the row of its first old code | The pipeline reads them there (7.5). |
| Scans by hand | Only the next possible scan is offered, after the last one and not later than the company time | "Refuse an impossible order or time". |
| Login limits | 5 wrong tries lock the user for 5 minutes, also for emails that do not exist. 30 wrong tries lock an address | The answer does not tell which emails exist. |
| Session cookie | No `Secure` flag | The site runs on http://127.0.0.1. Add the flag before using it behind https. |
| Phone search | The searched text is not put in the page address | A phone number would stay in the browser history. |
| CSV | Has no names, phones or addresses, and all filtered rows | An export is easily passed on. |
| Size of a parcel | Chosen on Send, saved at the start of the note | The schema has no column for it, and it does not change the price. |
| Tests | Use their own databases, `tadam_test` and `tadam_e2e` (port 8031), with 15 days | The demo data is never touched. |
| First published | The dashboard also shows the first published value when it differs from the present one | Both are recorded facts (7.6). |
| Home on slow phones | The part below the first screen is drawn just after it | It keeps the page quick on a slow phone. The trail also no longer needs the motion library. |
| Reading during a run | The dashboard takes the two result tables in the order in which a run replaces them | Otherwise the page and the run could wait for each other (deadlock). A test covers it. |
| Services photo | A photo of shelves was not used | It showed the name of a real company. |
