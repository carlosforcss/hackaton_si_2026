"""Case management engine.

The state machine lives in PostgreSQL (db/tramites.sql: open_case,
confirm_field_value, step_blockers, refresh_case_progress, verify_case_chain and
their triggers). This package calls those functions and writes the remaining
state transitions with plain SQL, always inserting a `case_events` row in the
same transaction. Entity (tenant) scoping is enforced here: every public entry
point loads the case through `load_case`, which 404s across entities.
"""
