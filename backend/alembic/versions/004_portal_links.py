"""Participant portal links: hashed capability token on case access grants

Revision ID: 004
Revises: 003
Create Date: 2026-11-30 12:00:00

"""
from typing import Sequence, Union

from alembic import op

revision: str = "004"
down_revision: Union[str, None] = "003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        """
        ALTER TABLE case_access_grants
          ADD COLUMN token_hash text UNIQUE,
          ADD COLUMN last_used_at timestamptz
        """
    )


def downgrade() -> None:
    op.execute("ALTER TABLE case_access_grants DROP COLUMN token_hash, DROP COLUMN last_used_at")
