"""Document types can be archived instead of deleted

Revision ID: 003
Revises: 002
Create Date: 2026-11-28 12:00:00

"""
from typing import Sequence, Union

from alembic import op

revision: str = "003"
down_revision: Union[str, None] = "002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TABLE document_types ADD COLUMN archived_at timestamptz")


def downgrade() -> None:
    op.execute("ALTER TABLE document_types DROP COLUMN archived_at")
