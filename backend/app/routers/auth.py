from datetime import datetime, timezone
import os
import re
import secrets
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from sqlalchemy.orm import Session
from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..models import Booking, CompanionProfile, Escrow, IDVerification, User
from ..schemas import (
    DemoLoginRequest,
    LoginRequest,
    RegisterRequest,
    SendEmailOtpRequest,
    SendOtpRequest,
    UserProfileUpdate,
    VerifyEmailOtpRequest,
    VerifyOtpRequest,
)
from ..security import (
    check_rate_limit,
    create_access_token,
    hash_password,
    issue_email_otp,
    issue_phone_otp,
    validate_upload_magic_bytes,
    verify_email_otp,
    verify_password,
    verify_phone_otp,
)

router = APIRouter(prefix="/api", tags=["auth"])

ALLOWED_UPLOAD_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".pdf"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
EMAIL_RX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "phone": user.phone,
        "role": user.role,
        "age": user.age,
        "area": user.area,
        "bio": user.bio,
        "interests": user.interests or [],
        "is_18_plus": user.is_18_plus,
        "email_verified": bool(user.email_verified),
        "phone_verified": user.phone_verified,
        "id_verified": user.id_verified,
        "id_verification_status": user.id_verification_status,
        "rating_avg": user.rating_avg,
        "offense_count": user.offense_count,
        "is_suspended": user.is_suspended,
        "is_banned": user.is_banned,
    }


@router.get("/public/config")
def public_config():
    return {
        "demo_mode_enabled": settings.ENABLE_DEMO_MODE,
        "environment": settings.ENVIRONMENT,
        "razorpay_mode": "live" if settings.RAZORPAY_KEY_ID else "sandbox",
        "email_otp_mode": "live" if (settings.SMTP_USER and settings.SMTP_PASSWORD) else "sandbox",
        "platonic_only": True,
        "service_city": "Jagdalpur",
    }


@router.post("/auth/register")
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    check_rate_limit(f"register:{client_ip}", limit=10, window_seconds=60)

    if not payload.is_18_plus or payload.age < 18:
        raise HTTPException(status_code=400, detail="You must be 18 years or older.")
    if not payload.terms_accepted:
        raise HTTPException(status_code=400, detail="You must accept the Terms of Service & DPDP Privacy Policy.")
    if payload.role not in ("client", "companion"):
        raise HTTPException(status_code=400, detail="Role must be client or companion.")
    if not EMAIL_RX.match(payload.email.strip()):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    existing = (
        db.query(User)
        .filter((User.email == payload.email.lower().strip()) | (User.phone == payload.phone.strip()))
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="Email or phone number is already registered.")

    now = datetime.now(timezone.utc)
    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower().strip(),
        phone=payload.phone.strip(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        age=payload.age,
        area=payload.area.strip() or "Dalpat Sagar",
        is_18_plus=True,
        phone_verified=False,
        id_verified=False,
        id_verification_status="unsubmitted",
        terms_accepted_at=now,
        privacy_accepted_at=now,
    )
    db.add(user)
    db.flush()

    if payload.role == "companion":
        first_last = payload.full_name.strip().split()
        display_name = (
            f"{first_last[0]} {first_last[-1][0]}." if len(first_last) > 1 else payload.full_name.strip()
        )
        db.add(
            CompanionProfile(
                user_id=user.id,
                display_name=display_name,
                city="Jagdalpur",
                area=user.area,
                age=user.age,
                hourly_rate_inr=350,
                bio="Verified 18+ platonic companion in Jagdalpur.",
                occasions=["Coffee & chat", "City walk"],
                languages=["Hindi", "English"],
                interests=["Chai", "City walks"],
            )
        )

    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, user.role)
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user)}


@router.post("/auth/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    check_rate_limit(f"login:{client_ip}", limit=15, window_seconds=60)

    ident = payload.identifier.strip().lower()
    user = (
        db.query(User)
        .filter(((User.email == ident) | (User.phone == payload.identifier.strip())) & User.is_deleted.is_(False))
        .first()
    )
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email/phone or password.")
    if user.is_banned:
        raise HTTPException(status_code=403, detail="Account permanently banned.")
    token = create_access_token(user.id, user.role)
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user)}


@router.post("/auth/demo-login")
def demo_login(payload: DemoLoginRequest, db: Session = Depends(get_db)):
    raise HTTPException(status_code=403, detail="Demo login has been removed. Please sign in with your account credentials.")


@router.get("/auth/me")
def get_me(user: User = Depends(get_current_user)):
    if user.is_deleted:
        raise HTTPException(status_code=401, detail="Account has been deleted.")
    return serialize_user(user)


@router.put("/auth/me")
def update_my_profile(
    payload: UserProfileUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user.full_name = payload.full_name.strip()
    user.area = payload.area.strip()
    user.bio = payload.bio.strip()
    user.interests = payload.interests
    db.commit()
    db.refresh(user)
    return {"message": "Profile updated.", "user": serialize_user(user)}


@router.delete("/auth/me")
def delete_my_account(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role == "admin":
        raise HTTPException(status_code=400, detail="Admin accounts cannot self-delete via API.")

    # Block deletion while escrow funds are held or disputed
    active_bookings = db.query(Booking).filter(Booking.client_id == user.id).all()
    if user.role == "companion":
        cp = db.query(CompanionProfile).filter(CompanionProfile.user_id == user.id).first()
        if cp:
            active_bookings.extend(db.query(Booking).filter(Booking.companion_id == cp.id).all())

    for bk in active_bookings:
        esc = db.query(Escrow).filter(Escrow.booking_id == bk.id).first()
        if esc and esc.status in ("held", "frozen_dispute"):
            raise HTTPException(
                status_code=409,
                detail="Cannot delete account while an active escrow hold or dispute is open.",
            )

    # DPDP Act 2023 anonymization & deactivation
    cp = db.query(CompanionProfile).filter(CompanionProfile.user_id == user.id).first()
    if cp:
        cp.is_active = False
        cp.display_name = "Deleted User"
        cp.upi_id = None
        cp.bank_ifsc = None

    user.is_deleted = True
    user.is_suspended = True
    user.id_verified = False
    user.full_name = "Deleted Member"
    user.email = f"deleted_{user.id}_{secrets.token_hex(4)}@deleted.meetzy.in"
    user.phone = f"+910000{user.id:06d}"
    user.bio = ""
    db.commit()
    return {"message": "Your Meetzy account and personal profile data have been deleted."}


@router.post("/auth/send-otp")
def send_otp(
    payload: SendOtpRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    client_ip = request.client.host if request.client else "unknown"
    check_rate_limit(f"otp_send:{user.id}:{client_ip}", limit=5, window_seconds=120)

    code = issue_phone_otp(payload.phone.strip(), db)
    resp = {"message": f"Verification OTP sent to {payload.phone.strip()}."}
    if settings.ENVIRONMENT != "production" and not settings.TWILIO_ACCOUNT_SID and not settings.MSG91_AUTH_KEY:
        resp["sandbox_otp"] = code
    return resp


@router.post("/auth/verify-otp")
def verify_otp(
    payload: VerifyOtpRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    client_ip = request.client.host if request.client else "unknown"
    check_rate_limit(f"otp_verify:{user.id}:{client_ip}", limit=10, window_seconds=120)

    if not verify_phone_otp(payload.phone.strip(), payload.code.strip(), db):
        raise HTTPException(status_code=400, detail="Invalid or expired 6-digit OTP.")
    user.phone_verified = True
    db.commit()
    db.refresh(user)
    return {"message": "Phone verified.", "user": serialize_user(user)}


@router.post("/auth/send-email-otp")
def send_email_otp_endpoint(
    payload: SendEmailOtpRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    client_ip = request.client.host if request.client else "unknown"
    check_rate_limit(f"email_otp_send:{user.id}:{client_ip}", limit=5, window_seconds=120)

    target_email = (payload.email or user.email).strip().lower()
    if target_email != user.email.lower():
        raise HTTPException(status_code=400, detail="Email must match your signed-in account email.")

    code, delivery = issue_email_otp(target_email, db, full_name=user.full_name)
    if delivery.get("sent"):
        return {
            "message": f"6-digit OTP sent to {target_email}. Check your inbox or Spam folder.",
            "delivery": "smtp",
        }
    return {
        "message": f"SMTP is not configured yet in backend/.env. Generated sandbox Email OTP for {target_email}.",
        "delivery": "sandbox",
        "sandbox_otp": code,
    }


@router.post("/auth/verify-email-otp")
def verify_email_otp_endpoint(
    payload: VerifyEmailOtpRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    client_ip = request.client.host if request.client else "unknown"
    check_rate_limit(f"email_otp_verify:{user.id}:{client_ip}", limit=10, window_seconds=120)

    target_email = (payload.email or user.email).strip().lower()
    if target_email != user.email.lower():
        raise HTTPException(status_code=400, detail="Email must match your signed-in account email.")

    if not verify_email_otp(target_email, payload.code.strip(), db):
        raise HTTPException(status_code=400, detail="Invalid or expired 6-digit Email OTP.")

    user.email_verified = True
    db.commit()
    db.refresh(user)
    return {"message": "Email verified successfully!", "user": serialize_user(user)}


@router.post("/verifications/submit")
async def submit_verification(
    document_type: str = Form(...),
    document_ref: str = Form(...),
    id_document: Optional[UploadFile] = File(default=None),
    selfie_image: Optional[UploadFile] = File(default=None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    upload_root = Path(settings.PRIVATE_UPLOAD_DIR)
    upload_root.mkdir(parents=True, exist_ok=True)

    id_ref = None
    selfie_ref = None

    async def _save_private(upload: UploadFile, prefix: str) -> str:
        ext = os.path.splitext(upload.filename or "")[1].lower()
        if ext not in ALLOWED_UPLOAD_EXTS:
            raise HTTPException(status_code=400, detail="Unsupported file type. Upload PNG, JPG, WEBP, or PDF.")
        raw = await upload.read()
        if len(raw) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=400, detail="File exceeds 5 MB limit.")
        validate_upload_magic_bytes(raw, ext)
        fname = f"{prefix}_{user.id}_{secrets.token_hex(8)}{ext}"
        (upload_root / fname).write_bytes(raw)
        return fname

    if id_document and id_document.filename:
        id_ref = await _save_private(id_document, "id")

    if selfie_image and selfie_image.filename:
        selfie_ref = await _save_private(selfie_image, "selfie")

    ver = IDVerification(
        user_id=user.id,
        document_type=document_type.strip(),
        document_ref=document_ref.strip(),
        id_image_url=id_ref,
        selfie_image_url=selfie_ref,
        status="pending",
    )
    db.add(ver)
    user.id_verification_status = "pending"
    db.commit()
    return {
        "message": "ID and selfie securely stored privately. An admin will review your 18+ verification.",
        "id": ver.id,
    }
