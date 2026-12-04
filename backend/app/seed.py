import os
from sqlalchemy.orm import Session
from .models import User
from .security import hash_password


def ensure_admin_user(db: Session) -> None:
    """
    Ensures the configured platform Admin account exists with zero demo/fake data.
    """
    admin_email = os.getenv("ADMIN_EMAIL", "jt3320223@gmail.com").strip().lower()
    admin_password = os.getenv("ADMIN_PASSWORD", "baby@#$@21@#$@")
    admin_phone = os.getenv("ADMIN_PHONE", "+919900000001")

    existing = db.query(User).filter(User.email == admin_email).first()
    if existing:
        existing.role = "admin"
        existing.is_18_plus = True
        existing.email_verified = True
        existing.phone_verified = True
        existing.id_verified = True
        existing.id_verification_status = "approved"
        existing.is_suspended = False
        existing.is_banned = False
        existing.is_deleted = False
        existing.password_hash = hash_password(admin_password)
        db.commit()
        return

    admin = User(
        full_name="Meetzy Admin",
        email=admin_email,
        phone=admin_phone,
        password_hash=hash_password(admin_password),
        role="admin",
        age=25,
        area="Civil Lines",
        is_18_plus=True,
        email_verified=True,
        phone_verified=True,
        id_verified=True,
        id_verification_status="approved",
    )
    db.add(admin)
    db.commit()


def seed_database(db: Session) -> None:
    ensure_admin_user(db)
