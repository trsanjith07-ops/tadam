"""Site and worker for the browser tests, on port 8031 with their own small database: python -m tests.e2e_server"""
import os
import subprocess
import sys

os.environ |= {"DB_NAME": "tadam_e2e", "SITE_PORT": "8031", "SEED_DAYS": "15"}

import psycopg

from backend import settings
from backend import setup as seed

with psycopg.connect(**settings.conninfo("postgres", "postgres"), autocommit=True) as c:
    c.execute("DROP DATABASE IF EXISTS tadam_e2e WITH (FORCE)")
seed.main()
worker = subprocess.Popen([sys.executable, "-m", "worker.main"])
try:
    subprocess.run([sys.executable, "-m", "backend.main"])
finally:
    worker.terminate()
