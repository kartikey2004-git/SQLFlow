FROM debian:bookworm-slim

RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends postgresql-15 python3-psycopg2 \
    && rm -rf /var/lib/apt/lists/*

COPY runner.py /opt/sqlflow/runner.py

# Sandbox starts commands explicitly; ENTRYPOINT and CMD are not used.
