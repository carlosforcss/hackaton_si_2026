from sqlalchemy import (
    ARRAY,
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    func,
)

from app.database import Base


class Entity(Base):
    """A client organization: the tenant. Every user and future resource hangs off
    ``entity_id``."""

    __tablename__ = "entity"

    id = Column(Integer, primary_key=True)
    name = Column(String(200), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class User(Base):
    __tablename__ = "users"
    __table_args__ = (UniqueConstraint("email", name="uq_users_email"),)

    id = Column(Integer, primary_key=True)
    entity_id = Column(
        Integer, ForeignKey("entity.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Globally unique: one account belongs to exactly one entity. Always stored
    # normalized (stripped + lowercased).
    email = Column(String, nullable=False)
    hashed_password = Column(String, nullable=False)
    # Administrator of the user's *own* entity; there is no platform-wide role.
    is_admin = Column(Boolean, nullable=False, default=False, server_default="false")
    full_name = Column(String, nullable=False)
    # Workflow roles ('gestor', 'analista', 'comite_credito', ...) matched against
    # step assignees and reviewers.
    roles = Column(ARRAY(String), nullable=False, default=list, server_default="{}")
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    # Bumped by logout-all; tokens carry it as `ver`.
    token_version = Column(Integer, nullable=False, default=0, server_default="0")


class AuthSession(Base):
    """One issued access token, keyed by the SHA-256 of its JWT `jti`. A token is
    only valid while its row exists, is unexpired, and is not revoked."""

    __tablename__ = "auth_session"

    jti_hash = Column(String(64), primary_key=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    expires_at = Column(DateTime(timezone=True), nullable=False, index=True)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class ShareLink(Base):
    """A secret link granting access to one resource without an account. Only the
    SHA-256 of the raw token is stored."""

    __tablename__ = "share_link"
    __table_args__ = (Index("ix_share_link_resource", "resource_type", "resource_id"),)

    id = Column(Integer, primary_key=True)
    entity_id = Column(
        Integer, ForeignKey("entity.id", ondelete="CASCADE"), nullable=False, index=True
    )
    token_hash = Column(String(64), unique=True, nullable=False)
    resource_type = Column(String(64), nullable=False)
    # A string so it can reference Postgres integers or Mongo ObjectIds.
    resource_id = Column(String(128), nullable=False)
    created_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
