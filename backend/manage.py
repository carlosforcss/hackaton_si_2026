#!/usr/bin/env python3
"""Management CLI for the Tu trámite backend.

Operational escape hatch, independent of the HTTP rules.

Usage (inside the container):
    python manage.py create-entity <name> --admin-email <email> [--password PW]
    python manage.py create-user <email> --entity-id <N> [--password PW] [--admin]
    python manage.py set-admin <email>
    python manage.py list-users
    python manage.py create-share-link <entity_id> <resource_type> <resource_id> [--expires-in-hours N]

Run via docker compose:
    docker compose exec backend python manage.py list-users
"""

import argparse
import asyncio
import getpass
import sys
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.config import PUBLIC_BASE_URL
from app.database import SessionLocal, engine
from app.models import Entity, User
from app.utils.access import create_share_link
from app.utils.security import hash_password, normalize_email, validate_new_password
from app.utils.users import find_user_by_email, is_email_conflict


def fail(message: str) -> None:
    print(f"Error: {message}", file=sys.stderr)
    sys.exit(1)


def read_password(args: argparse.Namespace) -> str:
    password = args.password or getpass.getpass("Password: ")
    try:
        return validate_new_password(password)
    except ValueError as error:
        fail(str(error))


async def cmd_create_entity(args: argparse.Namespace) -> None:
    name = args.name.strip()
    if not 1 <= len(name) <= 200:
        fail("entity name must be 1-200 characters")
    email = normalize_email(args.admin_email)
    password = read_password(args)
    async with SessionLocal() as db:
        if await find_user_by_email(db, email):
            fail(f"email '{email}' is already registered")
        entity = Entity(name=name)
        db.add(entity)
        await db.flush()
        db.add(
            User(
                entity_id=entity.id,
                email=email,
                hashed_password=await hash_password(password),
                is_admin=True,
            )
        )
        try:
            await db.commit()
        except IntegrityError as error:
            await db.rollback()
            if is_email_conflict(error):
                fail(f"email '{email}' is already registered")
            raise
        print(f"✓ Entity '{name}' created (id {entity.id}) with administrator {email}")


async def cmd_create_user(args: argparse.Namespace) -> None:
    email = normalize_email(args.email)
    password = read_password(args)
    async with SessionLocal() as db:
        if await db.get(Entity, args.entity_id) is None:
            fail(f"no entity with id {args.entity_id}")
        if await find_user_by_email(db, email):
            fail(f"email '{email}' is already registered")
        db.add(
            User(
                entity_id=args.entity_id,
                email=email,
                hashed_password=await hash_password(password),
                is_admin=args.admin,
            )
        )
        try:
            await db.commit()
        except IntegrityError as error:
            await db.rollback()
            if is_email_conflict(error):
                fail(f"email '{email}' is already registered")
            raise
        role = "administrator" if args.admin else "member"
        print(f"✓ User {email} created in entity {args.entity_id} as {role}")


async def cmd_set_admin(args: argparse.Namespace) -> None:
    email = normalize_email(args.email)
    async with SessionLocal() as db:
        user = await find_user_by_email(db, email)
        if user is None:
            fail(f"no user found with email '{args.email}'")
        user.is_admin = True
        await db.commit()
        print(f"✓ {email} is now an administrator of entity {user.entity_id}")


async def cmd_list_users(args: argparse.Namespace) -> None:
    async with SessionLocal() as db:
        users = (await db.scalars(select(User).order_by(User.id))).all()
        if not users:
            print("(no users registered yet)")
            return
        for u in users:
            role = "admin " if u.is_admin else "member"
            print(f"[{u.id:>4}]  entity={u.entity_id:<4}  {role}  {u.email}")


async def cmd_create_share_link(args: argparse.Namespace) -> None:
    expires_at = (
        datetime.now(timezone.utc) + timedelta(hours=args.expires_in_hours)
        if args.expires_in_hours is not None
        else None
    )
    async with SessionLocal() as db:
        if await db.get(Entity, args.entity_id) is None:
            fail(f"no entity with id {args.entity_id}")
        _, raw = await create_share_link(
            db,
            entity_id=args.entity_id,
            resource_type=args.resource_type,
            resource_id=args.resource_id,
            expires_at=expires_at,
        )
        await db.commit()
    print(f"{PUBLIC_BASE_URL}/acceso#{raw}")


async def main() -> None:
    parser = argparse.ArgumentParser(description="Tu trámite backend management CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    p_entity = sub.add_parser("create-entity", help="Create an entity and its administrator")
    p_entity.add_argument("name")
    p_entity.add_argument("--admin-email", required=True)
    p_entity.add_argument("--password", help="Prompted when omitted")

    p_user = sub.add_parser("create-user", help="Create a user inside an entity")
    p_user.add_argument("email")
    p_user.add_argument("--entity-id", type=int, required=True)
    p_user.add_argument("--password", help="Prompted when omitted")
    p_user.add_argument("--admin", action="store_true")

    p_admin = sub.add_parser("set-admin", help="Make an existing user an entity administrator")
    p_admin.add_argument("email")

    sub.add_parser("list-users", help="List users with entity and role")

    p_link = sub.add_parser("create-share-link", help="Create a secret access link")
    p_link.add_argument("entity_id", type=int)
    p_link.add_argument("resource_type")
    p_link.add_argument("resource_id")
    p_link.add_argument("--expires-in-hours", type=float)

    args = parser.parse_args()
    dispatch = {
        "create-entity": cmd_create_entity,
        "create-user": cmd_create_user,
        "set-admin": cmd_set_admin,
        "list-users": cmd_list_users,
        "create-share-link": cmd_create_share_link,
    }
    try:
        await dispatch[args.command](args)
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
