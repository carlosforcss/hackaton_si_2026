# Tu trámite

B2B platform. Monorepo: `frontend/` (Astro + React, static build), `backend/` (FastAPI) with PostgreSQL + MongoDB data sources and Redis cache, all in Docker behind one nginx entry point. Public host: `tutramite.carlostoolkit.com` (Caddy gateway in `../caddy` proxies to `127.0.0.1:3700`). No product resources exist yet; this is integration plumbing.

## Run locally

```
cp .env.example .env
docker compose up --build
```

- App: http://localhost:3700 · API docs: http://localhost:3700/api/docs · readiness: `/health/ready`
- Bootstrap an entity: open `/registro`, or `docker compose exec backend python manage.py create-entity <name> --admin-email <email>`.
- Other CLI: `create-user`, `set-admin`, `list-users`, `create-share-link` (see `backend/manage.py`).
- Backend tests (disposable DBs whose names contain `test`):
  `docker compose exec postgres createdb -U tutramite tutramite_test` once, then
  `docker compose run --rm -e DATABASE_URL=postgresql://tutramite:tutramite@postgres:5432/tutramite_test -e MONGO_DB=tutramite_test backend sh -c "pip install -q -r requirements-test.txt && alembic upgrade head && python -m pytest -q"`
- Frontend: `docker compose run --rm --no-deps frontend sh -c "npm test && npm run typecheck && npm run build"`. Installs use `npm ci` only; regenerate the lockfile with the Node 24 image (`npm install --package-lock-only`).
- Emails must be real-looking: `email-validator` rejects reserved TLDs such as `.test`; use `example.com`.

## Architecture

| Service | Role | Exposure |
|---|---|---|
| `entry` (local) / `nginx` (prod) | Single entry point: `/` frontend, `/api/*` + `/health/*` backend | only published port, `127.0.0.1:${ENTRY_PORT:-3700}` |
| `backend` | FastAPI, port 8000 | compose-internal |
| `frontend` | Astro dev server (local only; prod serves the static build from nginx) | compose-internal |
| `postgres` | entities, users, sessions, share links (Alembic) | compose-internal |
| `mongo` | document data (client + readiness check only for now) | compose-internal |
| `redis` | cache client + abuse rate limits (fail closed) | compose-internal |

Browser → API is always same-origin (relative `/api/...`): no CORS, no API URL variable. Migrations run on local start; in production they are a separate step.

## Conventions

- Code, identifiers, logs, API messages, comments: English. UI: Spanish only, through `frontend/src/i18n` (`t()` / `tError()`); no user-visible literal in `.astro`/`.tsx`.
- The backend never returns text meant for display, only `error.code`. Every new `ApiError` code must be added to `backend/app/errors` call sites, `frontend/src/lib/errorCodes.ts` and `frontend/src/i18n/es.ts` (a test guards the last two).
- New locale: add a catalog satisfying `Messages` plus a locale-selection mechanism (not built yet).
- Tenancy: an **Entity** is the tenant; every resource and user carries `entity_id`. Public `POST /api/auth/register-entity` creates an Entity plus its first user as administrator. Only administrators of that entity create further users (`POST /api/users`). `require_admin` means administrator of the caller's own entity; there is no platform superadmin. One email = one account = one entity.
- User auth: HttpOnly cookie session + CSRF header (`app/utils/security.py`).
- Link access (no account): secret link `/acceso#<token>` (fragment never reaches servers) → `POST /api/access/redeem` → HttpOnly grant cookie with link ids, revalidated against the DB on every request (`app/utils/access.py`). Resource routers create links with `create_share_link` after their own authorization, and guard routes as `owner OR admin OR require_link_access(...)`.

## Production

```
docker compose -f production.yml build
docker compose -f production.yml run --rm migrate
docker compose -f production.yml up -d
```

Requires `.env` values listed at the bottom of `.env.example` (`MONGO_ROOT_*`, `REDIS_PASSWORD`, creds in `MONGO_URL`/`REDIS_URL`, https `PUBLIC_BASE_URL`, `TRUSTED_PROXY_HOPS=2`). NEVER `down -v`: the volumes hold the only data. Caddy does not forward Cloudflare's client IP, so per-IP limits key on the Cloudflare edge address until it passes `CF-Connecting-IP`. DNS for `tutramite` must exist in Cloudflare.
