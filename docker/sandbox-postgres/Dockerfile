FROM debian:bookworm-slim

RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends postgresql-15 python3-psycopg2 sudo \
    && rm -rf /var/lib/apt/lists/*

COPY runner.py /opt/sqlflow/runner.py

# Sandbox starts commands explicitly; ENTRYPOINT and CMD are not used.

# The app writes query input/output files relative to the working directory and
# reads them back as /vercel/sandbox/<file>. Custom images start in "/", so set it.
WORKDIR /vercel/sandbox
