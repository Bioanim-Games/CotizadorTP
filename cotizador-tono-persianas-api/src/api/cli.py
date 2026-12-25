"""CLI administration utilities for Toño Persianas (vault master password & initial owner bootstrap)."""

import argparse
import getpass
import sys

from sqlalchemy import func, select

from api.core.config import get_settings
from api.core.database import Base, SessionLocal, engine, install_sqlite_triggers_and_views
import api.models  # noqa: F401
from api.models.core import UserProfile, utcnow
from api.models.enums import UserRole
from api.services.security_crypto import (
    ensure_security_config,
    hash_password,
    normalize_email,
    normalize_operator_code,
    record_security_audit,
    validate_master_password,
    validate_user_password,
)


def _run_setup_vault(args: argparse.Namespace) -> int:
    settings = get_settings()
    if settings.database_url.startswith("sqlite"):
        Base.metadata.create_all(bind=engine)
        install_sqlite_triggers_and_views(engine)

    master_password = args.master_password
    if not master_password:
        first = getpass.getpass("Nueva Llave Maestra de la Bóveda (mín. 10 caracteres): ")
        confirm = getpass.getpass("Confirmar Llave Maestra: ")
        if first != confirm:
            print("Error: Las contraseñas no coinciden.", file=sys.stderr)
            return 1
        master_password = first

    validate_master_password(master_password)

    with SessionLocal() as db:
        cfg = ensure_security_config(db)
        cfg.vault_password_hash = hash_password(master_password)
        cfg.vault_failed_attempts = 0
        cfg.vault_locked_until = None
        record_security_audit(db, event_type="VAULT_INITIALIZED", details={"source": "CLI"})

        if args.owner_email:
            email = normalize_email(args.owner_email)
            owner_password = args.owner_password or getpass.getpass(
                f"Contraseña para el Dueño ({email}, mín. 8 caracteres): "
            )
            validate_user_password(owner_password)
            op_code = normalize_operator_code(args.operator_code or "AP")
            existing = db.scalar(select(UserProfile).where(func.lower(UserProfile.email) == email))
            if existing is None:
                owner = UserProfile(
                    email=email,
                    full_name=(args.owner_name or "Dueño Toño Persianas").strip(),
                    role=UserRole.OWNER,
                    operator_code=op_code,
                    is_active=True,
                    password_hash=hash_password(owner_password),
                    must_change_password=False,
                    password_updated_at=utcnow(),
                )
                db.add(owner)
                db.flush()
                record_security_audit(
                    db,
                    event_type="VAULT_USER_CREATED",
                    target_user_id=owner.id,
                    details={"source": "CLI", "email": email, "role": "owner"},
                )
                print(f"Dueño creado en BD: {owner.full_name} <{owner.email}> ({owner.operator_code})")
            else:
                existing.role = UserRole.OWNER
                existing.is_active = True
                existing.operator_code = op_code
                if args.owner_name:
                    existing.full_name = args.owner_name.strip()
                existing.password_hash = hash_password(owner_password)
                existing.password_updated_at = utcnow()
                existing.failed_login_attempts = 0
                existing.locked_until = None
                record_security_audit(
                    db,
                    event_type="VAULT_USER_UPDATED",
                    target_user_id=existing.id,
                    details={"source": "CLI", "email": email, "password_reset": True},
                )
                print(f"Dueño actualizado en BD: {existing.full_name} <{existing.email}>")

        db.commit()
    print("Llave Maestra de la Bóveda guardada en la base de datos (hash scrypt).")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(prog="api.cli", description="Utilidades de seguridad de Toño Persianas")
    sub = parser.add_subparsers(dest="command", required=True)

    setup_p = sub.add_parser("setup-vault", help="Inicializa o rota la Llave Maestra de la Bóveda en BD")
    setup_p.add_argument("--master-password", default=None, help="Llave Maestra (mín. 10 caracteres)")
    setup_p.add_argument("--owner-email", default=None, help="Correo del Dueño inicial a crear/actualizar")
    setup_p.add_argument("--owner-name", default=None, help="Nombre completo del Dueño")
    setup_p.add_argument("--owner-password", default=None, help="Contraseña del Dueño (mín. 8 caracteres)")
    setup_p.add_argument("--operator-code", default="AP", help="Código de operador (2-4 caracteres)")

    args = parser.parse_args()
    if args.command == "setup-vault":
        return _run_setup_vault(args)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
