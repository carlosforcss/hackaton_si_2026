"""Casework engine: parties, case types, cases, steps, documents, fields, audit log

The schema lives in db/tramites.sql (tables, triggers, PL/pgSQL engine functions).
Business rules implemented in SQL (open_case, confirm_field_value, step_blockers,
refresh_case_progress, verify_case_chain) are called by the API, not duplicated.

Revision ID: 002
Revises: 001
Create Date: 2026-11-28 00:00:00

"""
from pathlib import Path
from typing import Sequence, Union

from alembic import op

revision: str = "002"
down_revision: Union[str, None] = "001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

SCHEMA_FILE = Path(__file__).resolve().parents[2] / "db" / "tramites.sql"

DOWNGRADE_SQL = """
DROP VIEW IF EXISTS inbox_items;
DROP VIEW IF EXISTS case_field_conflicts;
DROP TABLE IF EXISTS case_events, case_access_grants, case_field_values, case_documents,
  evidences, step_submissions, case_steps, case_watchers, case_parties, cases, folio_counters,
  case_type_versions, case_types, document_types, step_kinds, participants, parties CASCADE;
DROP FUNCTION IF EXISTS guard_approval_close(), step_blockers(uuid), confirm_field_value(uuid, integer),
  open_case(uuid, integer, text, jsonb, jsonb), find_reusable_document(uuid, uuid, int),
  on_step_closed(), refresh_case_progress(uuid), next_folio(uuid), verify_case_chain(uuid),
  case_events_append_only(), case_event_chain(), case_event_digest(text, uuid, int, text, actor_type, text, timestamptz, jsonb),
  forbid_published_definition_edit();
DROP TYPE IF EXISTS field_value_status, field_source, doc_status, capture_kind, doc_ownership,
  evidence_kind, actor_type, review_status, assignee_type, step_status, case_status,
  authored_by, version_status, party_kind;
ALTER TABLE users DROP COLUMN IF EXISTS roles, DROP COLUMN IF EXISTS full_name;
"""


def _run(sql: str) -> None:
    # Raw DBAPI cursor: the scripts contain `%` and `:` that SQLAlchemy/psycopg2
    # would otherwise treat as parameter markers.
    with op.get_bind().connection.cursor() as cursor:
        cursor.execute(sql)


def upgrade() -> None:
    _run(SCHEMA_FILE.read_text(encoding="utf-8"))


def downgrade() -> None:
    _run(DOWNGRADE_SQL)
