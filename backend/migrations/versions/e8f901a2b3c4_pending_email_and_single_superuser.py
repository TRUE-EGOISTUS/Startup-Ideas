"""add pending email and enforce a single superuser

Revision ID: e8f901a2b3c4
Revises: 20261112attach
Create Date: 2026-12-16
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e8f901a2b3c4"
down_revision: Union[str, Sequence[str], None] = "20261112attach"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("pending_email", sa.String(length=100), nullable=True))
    op.execute(sa.text("UPDATE users SET is_superuser = false WHERE is_superuser IS NULL"))
    op.alter_column("users", "is_superuser", existing_type=sa.Boolean(), nullable=False)
    op.create_index("ix_users_pending_email", "users", ["pending_email"], unique=True)
    op.create_index(
        "uq_users_single_superuser",
        "users",
        ["is_superuser"],
        unique=True,
        postgresql_where=sa.text("is_superuser IS TRUE"),
    )


def downgrade() -> None:
    op.drop_index("uq_users_single_superuser", table_name="users")
    op.drop_index("ix_users_pending_email", table_name="users")
    op.alter_column("users", "is_superuser", existing_type=sa.Boolean(), nullable=True)
    op.drop_column("users", "pending_email")
