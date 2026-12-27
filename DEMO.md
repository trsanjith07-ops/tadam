# The demo in 6 minutes

Two teams each make a normal change. Together they break a number, and no job fails. FAULTLINE proves why. All data is synthetic.

## Before the demo

**Reset everything to the start.** One line, about 45 seconds. It needs no internet, once everything was started before. It deletes Tadam's demo data and FAULTLINE's reports, and nothing else:

```powershell
docker compose -f docker-compose.yml -f monitoring/docker-compose.yml down -v; docker compose -f docker-compose.yml -f monitoring/docker-compose.yml up -d --wait
```

**Then prepare "yesterday", about 1 minute.** Log in at http://127.0.0.1:8030/staff/login as Meera (`meera@tadam.example`, password in `.env`).

1. **Close the day** (bottom left), then the button **Close the day**, and once more in the dialog. Wait for "Published": 97.0%.
2. **Stations → Merge two stations.** First station Guindy, second station Velachery. Name `Guindy Velachery`, code `GVY`. **Merge stations**, type `GVY`, confirm.
3. **Close the day** once more. Published: 97.1% for 6 January.

**Open these windows, in this order:**

| Window | Page | Logged in |
| --- | --- | --- |
| 1 | http://127.0.0.1:8030 | nobody |
| 2 | http://127.0.0.1:8030/staff (a private window) | Arun, `arun@tadam.example` |
| 3 | http://127.0.0.1:8000 | not needed |

**Check in the morning:**

- [ ] Docker Desktop says that the engine is running, and C: has more than 5 GB free
- [ ] The reset and the preparation are done
- [ ] Window 1: parcel `TDM000073177` says "Delivered on time"
- [ ] Window 2: the dashboard shows 97.1%, without a warning
- [ ] Window 3: the newest incident says "No incident", and the page says "Live"
- [ ] `faultline check` (step 6) says READY everywhere except "Team notes"
- [ ] The window with FAULTLINE is wide, so that the column "Result" can be seen
- [ ] The computer does not go to sleep, and notifications are off

## 1. The company and one parcel (45 seconds)

**Click:** window 1. Show Home. Type `TDM000073177` in the tracking box, and choose **Track**.

**Say:** "Tadam is a demo parcel company in Chennai. This parcel was promised by 2 in the afternoon. It came on time."

Scroll down a little. Point at the delivery time and at "Delivered on time".

**Waiting:** none.

## 2. Two teams, two normal changes (75 seconds)

**Click:** window 2, **Changes**. Point at "Merged Guindy (GDY) and Velachery (VLC)".

**Say:** "Yesterday the operations team merged two stations. The number stayed at 97%."

**Click:** **Pipeline → Parcel promises → Open draft → Check → Deploy**, and **Deploy** in the dialog. Then **Pipeline → Run now**, and confirm.

**Say:** "Today an engineer makes a query simpler. The check is green, and every step finishes."

**Waiting:** about 4 seconds for the run.

**Click:** **Dashboard**. Then window 1, and load the parcel again.

**Say:** "On time falls from 97% to 88%. No job failed. The same parcel, with the same delivery time, is now called late."

## 3. Searching by hand (45 seconds)

**Click:** window 2, **Dashboard**, late by station: Guindy Velachery is on top. Then **Changes**.

**Say:** "We see where, but not why. The merge was fine yesterday. The new SQL passed its check. Each change looks innocent, and each team would say that it was the other one."

**Waiting:** none. FAULTLINE is ready by now.

## 4. FAULTLINE has already investigated (90 seconds)

**Click:** window 3, the newest incident, 87.9%.

**Say:** "Nobody asked FAULTLINE. It saw the run, and was ready about 7 seconds later."

Point at **Proof**, one field after the other.

**Say:** "It ran our pipeline again on copies. Without the merge: 97%. Without the new SQL: 97%. Only with both: 88%. That is a proof and not a guess."

Point at **Impact**.

**Say:** "111 parcels are wrongly called late. 35 really were late, and it keeps them apart."

**Waiting:** none.

## 5. The fix (75 seconds)

**Click:** **Draft and review a fix → Draft and test fixes**.

**Waiting:** about 4 seconds.

**Say:** "Fix B brings the number back to 94%, and that looks normal. But 38 parcels are still wrong, so it is rejected. Fix A repairs all of them."

**Click:** type your name, **Approve this patch**.

**Say:** "A person decides. FAULTLINE cannot change anything at Tadam."

**Click:** window 2, **Pipeline → Parcel promises**, version 1, **Deploy again**, and **Deploy** in the dialog. Then **Pipeline → Run now**, and confirm.

**Waiting:** about 4 seconds for the run, and 5 more for FAULTLINE.

**Click:** window 3: "Recovered". Window 1, load the parcel again: "Delivered on time".

**Say:** "The company applied the fix. The number is 97% again, and the parcel is on time."

## 6. How it was connected (30 seconds)

**Click:** a terminal in the project folder:

```powershell
docker compose -f docker-compose.yml -f monitoring/docker-compose.yml exec faultline faultline check
```

**Say:** "Three steps: a login that can only read, one file with fewer than 180 lines, and start. Tadam's own code did not change for this."

**Waiting:** about 5 seconds.

## If something fails

| What you see | What to do |
| --- | --- |
| A page does not open | `docker compose -f docker-compose.yml -f monitoring/docker-compose.yml up -d --wait`. The data and the reports stay |
| FAULTLINE shows nothing new after 30 seconds | Load window 3 again. If the page is not "Live": the line above |
| The new SQL is deployed, but the number did not fall | The merge is missing. Do it, close the day, and run again |
| "A pipeline run is still open" | Wait 5 seconds and click again |
| FAULTLINE says INSUFFICIENT_EVIDENCE | A promised time was changed and corrected before. Reset, then prepare again (2 minutes) |
| The fix page says that the problem is not there any more | The SQL was put back before the fix was drafted. Go on with step 6 |
| Nothing helps | Show the pictures in `docs/demo/`, taken from a real run |

## One more story, if there is time

On fresh data: as Meera, **Stations → Kukatpally**, change "Day, promised by" from 14:00 to `04:00` (4 in the morning instead of the afternoon) and save. As Arun, **Run now**. On time falls from 96.3% to 92.0%, and FAULTLINE proves this one change. The approved fix is the earlier time, 14:00, which Meera enters by hand.

## Stop

```powershell
docker compose -f docker-compose.yml -f monitoring/docker-compose.yml down
```

The data and the reports stay for the next start.
