# Tadam and FAULTLINE

[FAULTLINE](https://github.com/t-r-samiksha/FaultLine) watches Tadam's on-time number with a login that can only read. When the number is suddenly wrong, it copies the data to a sandbox, runs the pipeline again with the recent changes undone, and shows which changes caused it. A person approves the fix, and Tadam applies it.

Tadam does not need FAULTLINE. Without it, the website and the staff area work as before.

## Connect in 3 steps

You need Docker Desktop, and Tadam's `.env` (copy `.env.example`). All commands run in the project folder.

**1. Give a login that can only read.** Tadam has one already: `tadam_reader`. Its password is `TADAM_READER_PASSWORD` in `.env`. It cannot see names, phones or addresses.

**2. Add one file.** [`tadam_connector.py`](tadam_connector.py) says where the number, the pipeline steps and the changes are, and how a change is undone on a copy. FAULTLINE itself is installed from GitHub, version 0.1.0, and is not changed.

**3. Start.** This starts Tadam, FAULTLINE and the sandbox:

    docker compose -f docker-compose.yml -f monitoring/docker-compose.yml up --build

Then open http://127.0.0.1:8000/live. FAULTLINE notices every pipeline run by itself.

Check the connection. Every line except "Team notes" must say READY, because Tadam keeps no such notes:

    docker compose -f docker-compose.yml -f monitoring/docker-compose.yml exec faultline faultline check

## What is where

| File | What it is |
| --- | --- |
| `tadam_connector.py` | The only code that knows both sides |
| `test_connector.py` | Tests for every kind of change, its undo, private columns and the login |
| `Dockerfile`, `docker-compose.yml` | FAULTLINE, and the sandbox as a separate PostgreSQL 16 server |
| `sandbox.sql` | The sandbox's own limited login |
| `.env.example` | Optional: the AI |
| `PROBLEMS.md` | Problems of FAULTLINE 0.1.0 that we found |

| Port, open to this computer only | |
| --- | --- |
| 8030, 5440 | Tadam's website and database |
| 8000 | FAULTLINE's page |
| 5436 | The sandbox |

**FAULTLINE's page has no login.** Never open port 8000 to a network.

## What it can undo

| Change in Tadam | Kind | Undo in the sandbox |
| --- | --- | --- |
| New SQL for a step | code | The earlier version |
| A merge of two stations | network | The scans get the first old station code again |
| A promised time | config | The earlier value from `ops.settings_history`. After a merge it belongs to the first old station code |
| Opening hours, prices, help texts, staff users | config | Not needed: the pipeline does not read them |
| The number of days of a service | config | Not possible. FAULTLINE says so |
| Closing a day | | Not a change of the pipeline, so it is not listed |

Before a copy goes to the sandbox, tracking numbers and the names of people who recorded a scan are replaced. The sandbox lives in memory, and is empty after a restart. The reports are kept in the volume `reports`.

## The AI is optional

Without a key everything works. To use Groq's free plan, copy `monitoring/.env.example` to `monitoring/.env`, add your own key and start again. The AI never decides a verdict. It was not tested with Tadam, because no key was set.

## Tests

    docker compose -f docker-compose.yml -f monitoring/docker-compose.yml run --rm --build monitoring-tests

They take about a minute and use their own database.
