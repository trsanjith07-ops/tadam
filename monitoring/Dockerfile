# FAULTLINE v0.1.0 from GitHub, with Tadam's connector beside it. The full address is needed: the name "faultline" on PyPI may belong to somebody else.
FROM python:3.12-slim AS install
RUN apt-get update -q && apt-get install -qy --no-install-recommends git
RUN python -m venv /venv && /venv/bin/pip install --no-cache-dir "git+https://github.com/t-r-samiksha/FaultLine@v0.1.0"

FROM python:3.12-slim AS faultline
ENV PATH="/venv/bin:$PATH" PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /monitoring
COPY --from=install /venv /venv
COPY tadam_connector.py ./
# The reports are kept in runs/, which is a volume.
RUN useradd --system monitor && mkdir runs && chown monitor runs
USER monitor
CMD ["faultline", "start", "--host", "0.0.0.0"]

# Only for the tests: Tadam's own code is mounted at /tadam, so that the tests can make real changes in a database of their own.
FROM faultline AS test
USER root
RUN pip install --no-cache-dir pytest argon2-cffi psycopg-pool
USER monitor
COPY test_connector.py ./
ENV PYTHONPATH=/tadam
CMD ["python", "-m", "pytest", "-q", "-p", "no:cacheprovider", "test_connector.py"]
