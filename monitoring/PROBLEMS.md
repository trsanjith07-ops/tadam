# Problems found in FAULTLINE 0.1.0

Found while connecting Tadam. FAULTLINE's code was not changed.

## 1. A setting that was wrong and then corrected can hide a later cause

**What happens.** The verdict is INSUFFICIENT_EVIDENCE although one change is clearly the cause. Nothing wrong is blamed.

**How to repeat it,** on fresh data, as Meera and then Arun:

1. Stations, Kukatpally: change Day from 14:00 to 04:00. Then change it back to 14:00.
2. Stations, Hebbal: change Day from 14:00 to 04:00.
3. Pipeline: Run now.

The test `test_a_corrected_time_is_never_blamed` in `test_connector.py` does the same.

**The exact answer** (36 days of data, 92.5% instead of 96.3%):

    No single undo fixes the number. Sets that each break it: SUS-03 and SUS-05
    Not tested, because they cannot be undone: SUS-01
    No change is supported by 2 independent checks

SUS-03 is the first change at Kukatpally, and SUS-05 the one at Hebbal. SUS-01 changed opening hours, which the pipeline does not read.

**Why.** The search tries SUS-03 without its correction SUS-04. That was never the state of the company, but it breaks the number too, so FAULTLINE sees two separate causes. For SQL the newest version of a step wins, and the same story with SQL was PROVEN in our test. For settings there is no such rule: `pipeline_with` in `sandbox.py` runs the undo statements of settings in the order of the list and not newest first.

**What our connector does about the order.** It sets `changes_shape` for the newest change of each promised time, so that this one is undone first. For three or more changes of the same time within 30 days the order can still be wrong.

**For the demo:** reset between the stories.

## 2. More than 100% of the bad records

The incident page says, for the merge and the SQL change: "station = GVY: 116 of 204 are bad, which explains 102.8% of the extra bad records". Other stations had fewer late parcels than usual that day, so the sum is over 100. It is correct, but it reads like a mistake.

## 3. "Could not be fully checked" for steps that have no check

The guide says that an empty list from `step_checks` means that a step has no check. The page then shows "Missing: Step clean_scans could not be fully checked" for each such step. This changes no verdict.

## 4. The column "Result" is cut off in a narrow window

On the page with the fixes, at a width of about 1200 px, the last column (Recommended or Rejected) needs sideways scrolling. Use a wide window or a smaller zoom.
