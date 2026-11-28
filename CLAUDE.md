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

## Case management (trámites)

The product core. Spec: a versioned JSON **definition** (`backend/contracts/definition.schema.json`) is instantiated when a case (expediente) opens: requirements → `case_documents`, steps → `case_steps`. Documents and field values belong to the case; steps only fulfill, show or produce them.

- **Schema and engine live in PostgreSQL**: `backend/db/tramites.sql` (applied by Alembic `002_casework.py`; edit it before the first deploy of a change, otherwise add a new migration). `open_case`, `confirm_field_value`, `step_blockers`, `refresh_case_progress`, `verify_case_chain` and their triggers are called from Python, never reimplemented. Differences from the original design annex: `org_id` → `entity.id` (int), user refs are int, polymorphic actor ids are text, event hashes use a timezone-independent timestamp.
- **Casework code uses plain SQL** (`sqlalchemy.text` via `app/casework/sql.py`), not ORM models, because the state machine is SQL. `app/casework/`: `engine.py` (case loading, `emit` events, `when` conditions, closing steps), `cases.py` (open/list/detail/events/inbox), `catalog.py` (document types, case types, versions, parties), `review.py` (validate/reject documents, confirm fields), `steps.py` (internal submissions, approvals with quorum), `ingest.py` (`record_upload`, `record_extraction`: what upload endpoints and the extraction worker will write), `demo.py`.
- Every action that changes a case inserts a `case_events` row in the same transaction (hash-chained, append-only; `GET /api/cases/{id}/verify`).
- Every entity-scoped query goes through `load_case` / `org_id`; a case of another entity is `404 case.not_found`.
- Definitions are validated by `backend/tools/validate_definition.py` (also CLI: `python tools/validate_definition.py examples/credito_pyme.json`) against the entity's own `document_types` catalog.
- Workflow roles are free text on `users.roles` (`gestor`, `analista`, `comite_credito`…) and match step `assignee`/`review.role`. Entity admins and the case manager can act on every step.
- Demo: `python manage.py seed-demo <entity_id>` (users `ana|luis|sofia|diego@demo.mx`, password `demo-password-1`, catalog, both case types published, parties) then `python manage.py demo-case <entity_id>` (credit case up to the committee decision with a razón social conflict). Tests build the same data through `tests/casework_helpers.py`.
- Not built yet: external participant sessions (magic link/Redis), S3 uploads, LLM extraction worker, SSE (the console polls every 8 s), external mobile portal, case-type designer UI, agent. `OPENAI_API_KEY` and S3 settings will be added with those.
- Frontend console: `/` (pendientes), `/expedientes`, `/expedientes/nuevo`, `/expediente?id=` (static build, so the id is a query parameter). Run frontend tests with `docker compose run --rm --no-deps frontend ...`, not `exec` into the dev container (it corrupts Vite's dependency cache).

## Conventions

- Code, identifiers, logs, API messages, comments: English. UI: Spanish only, through `frontend/src/i18n` (`t()` / `tError()`); no user-visible literal in `.astro`/`.tsx`.
- The backend never returns text meant for display, only `error.code`. Every new `ApiError` code must be added to `backend/app/errors` call sites, `frontend/src/lib/errorCodes.ts` and `frontend/src/i18n/es.ts` (a test guards the last two).
- New locale: add a catalog satisfying `Messages` plus a locale-selection mechanism (not built yet).
- Tenancy: an **Entity** is the tenant; every resource and user carries `entity_id`. Public `POST /api/auth/register-entity` creates an Entity plus its first user as administrator. Only administrators of that entity create further users (`POST /api/users`). `require_admin` means administrator of the caller's own entity; there is no platform superadmin. One email = one account = one entity.
- User auth: HttpOnly cookie session + CSRF header (`app/utils/security.py`).
- Link access (no account): secret link `/acceso#<token>` (fragment never reaches servers) → `POST /api/access/redeem` → HttpOnly grant cookie with link ids, revalidated against the DB on every request (`app/utils/access.py`). Resource routers create links with `create_share_link` after their own authorization, and guard routes as `owner OR admin OR require_link_access(...)`.

## Production

```
docker compose -f production.yml --profile migrate build
docker compose -f production.yml run --rm migrate
docker compose -f production.yml up -d
```

`--profile migrate` is required: the one-shot `migrate` service has its own image, and a plain `build` leaves it stale (new migrations silently not applied).

Requires `.env` values listed at the bottom of `.env.example` (`MONGO_ROOT_*`, `REDIS_PASSWORD`, creds in `MONGO_URL`/`REDIS_URL`, https `PUBLIC_BASE_URL`, `TRUSTED_PROXY_HOPS=2`). NEVER `down -v`: the volumes hold the only data. Caddy does not forward Cloudflare's client IP, so per-IP limits key on the Cloudflare edge address until it passes `CF-Connecting-IP`. DNS for `tutramite` must exist in Cloudflare.
