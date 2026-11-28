FROM python:3.12.15-slim-trixie@sha256:a6e34c598f2467ed0e9a8d349809fcd8b5c603269512df273a0bb1784edc11b1

WORKDIR /app

# Hash-locked dependency closure (requirements.txt + gunicorn); see the header
# of requirements.lock for how to regenerate it.
COPY requirements.lock .
RUN pip install --no-cache-dir --require-hashes -r requirements.lock

COPY . .

# Bytecode is compiled once here as root so the read-only runtime filesystem
# never needs to write __pycache__. The app runs as an unprivileged user that
# owns nothing under /app.
RUN python -m compileall -q /app \
    && useradd --system --uid 10001 --no-create-home --shell /usr/sbin/nologin app \
    # Participant uploads: the one writable path, mounted as a volume in production.
    && mkdir -p /data/uploads && chown 10001 /data/uploads

ENV PYTHONPATH=/app \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    WEB_CONCURRENCY=2 \
    # Only the compose network's private ranges may set X-Forwarded-* (gunicorn
    # and uvicorn read this list); nginx is the sole direct peer.
    FORWARDED_ALLOW_IPS=127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16

USER 10001

# Schema migrations are NOT run here: they are a separate, locked, one-shot
# step (`docker compose -f production.yml run --rm migrate`) so a restart never
# changes the schema.
# The control socket is unneeded (and its default path is under a home
# directory that does not exist on the read-only filesystem).
CMD ["sh", "-c", "exec gunicorn app.main:app -k uvicorn.workers.UvicornWorker -w ${WEB_CONCURRENCY} --bind 0.0.0.0:8000 --no-control-socket"]
