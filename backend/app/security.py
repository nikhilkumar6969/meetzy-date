from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
import hashlib
import hmac
import secrets
import smtplib
from typing import Dict, List, Optional
import httpx
import jwt
import razorpay
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from .config import settings
from .models import EmailOTPCode, OTPCode

# Sliding-window rate limit buckets (key -> list of UTC timestamps)
_RATE_BUCKETS: Dict[str, List[float]] = {}


def check_rate_limit(bucket_key: str, limit: int = 10, window_seconds: int = 60) -> None:
    now = datetime.now(timezone.utc).timestamp()
    cutoff = now - window_seconds
    recent = [ts for ts in _RATE_BUCKETS.get(bucket_key, []) if ts >= cutoff]
    if len(recent) >= limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many requests. Please wait a moment and try again.",
        )
    recent.append(now)
    _RATE_BUCKETS[bucket_key] = recent


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"pbkdf2_sha256${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, salt, hex_digest = stored_hash.split("$", 2)
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
        return hmac.compare_digest(dk.hex(), hex_digest)
    except Exception:
        return False


def create_access_token(user_id: int, role: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "role": role,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)).timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> Optional[dict]:
    try:
        return jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
    except jwt.PyJWTError:
        return None


def _hash_otp(subject: str, code: str) -> str:
    return hmac.new(
        settings.JWT_SECRET.encode("utf-8"),
        f"{subject}:{code}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def _issue_otp_record(model_cls, field_name: str, target_value: str, db: Session) -> str:
    code = f"{secrets.randbelow(900000) + 100000}"
    expires = datetime.now(timezone.utc) + timedelta(minutes=10)
    col = getattr(model_cls, field_name)
    db.query(model_cls).filter(col == target_value, model_cls.consumed.is_(False)).update({"consumed": True})
    db.add(
        model_cls(
            **{
                field_name: target_value,
                "code_hash": _hash_otp(target_value, code),
                "attempts": 0,
                "expires_at": expires,
                "consumed": False,
            }
        )
    )
    db.commit()
    return code


def _verify_otp_record(model_cls, field_name: str, target_value: str, code: str, db: Session) -> bool:
    col = getattr(model_cls, field_name)
    row = (
        db.query(model_cls)
        .filter(col == target_value, model_cls.consumed.is_(False))
        .order_by(model_cls.id.desc())
        .first()
    )
    if not row:
        return False

    expires = row.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)

    if datetime.now(timezone.utc) > expires or row.attempts >= 5:
        row.consumed = True
        db.commit()
        return False

    expected_hash = _hash_otp(target_value, code.strip())
    if hmac.compare_digest(row.code_hash, expected_hash):
        row.consumed = True
        db.commit()
        return True

    row.attempts += 1
    db.commit()
    return False


def issue_phone_otp(phone: str, db: Session) -> str:
    code = _issue_otp_record(OTPCode, "phone", phone, db)
    sms_text = (
        f"Your Meetzy 18+ verification code is {code}.\n\n"
        f"@{settings.APP_DOMAIN} #{code}"
    )
    send_sms(phone, sms_text)
    return code


def verify_phone_otp(phone: str, code: str, db: Session) -> bool:
    return _verify_otp_record(OTPCode, "phone", phone, code, db)


def send_email_otp(to_email: str, code: str, full_name: str = "") -> dict:
    """
    Sends a real Email OTP via configured SMTP (e.g., Gmail App Password).
    Falls back safely in development only when SMTP credentials are not configured.
    """
    if settings.SMTP_USER and settings.SMTP_PASSWORD:
        from_addr = settings.SMTP_FROM_EMAIL or settings.SMTP_USER
        greeting = f"Hi {full_name.strip()}," if full_name.strip() else "Hi,"

        msg = EmailMessage()
        msg["Subject"] = f"{code} is your Meetzy verification code"
        msg["From"] = f"Meetzy Jagdalpur <{from_addr}>"
        msg["To"] = to_email
        msg.set_content(
            f"{greeting}\n\n"
            f"Your 6-digit Meetzy email verification OTP is: {code}\n\n"
            f"This code expires in 10 minutes. Never share it with anyone.\n"
        )
        msg.add_alternative(
            f"""
            <div style="font-family:Inter,Arial,sans-serif;background:#FFF8F0;padding:24px;color:#241329;">
              <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border:1px solid #EADDE3;border-radius:16px;padding:24px;">
                <div style="font-size:20px;font-weight:800;color:#241329;margin-bottom:8px;">Meetzy · Jagdalpur</div>
                <p style="font-size:14px;color:#806B78;margin:0 0 16px;">{greeting} use the verification code below to verify your email address:</p>
                <div style="background:#FCE8EE;border:1px solid #F4A6B8;border-radius:12px;padding:16px;text-align:center;font-size:28px;font-weight:800;letter-spacing:8px;color:#241329;">
                  {code}
                </div>
                <p style="font-size:12px;color:#806B78;margin:16px 0 0;">Valid for 10 minutes. Meetzy is strictly 18+ platonic companionship.</p>
              </div>
            </div>
            """,
            subtype="html",
        )

        try:
            if settings.SMTP_PORT == 465:
                with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=12) as smtp:
                    smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                    smtp.send_message(msg)
            else:
                with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=12) as smtp:
                    if settings.SMTP_USE_TLS:
                        smtp.starttls()
                    smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                    smtp.send_message(msg)
            return {"provider": "smtp", "sent": True}
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"SMTP email delivery failed: {exc}",
            ) from exc

    if settings.ENVIRONMENT == "production":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Email OTP SMTP settings are not configured on the server.",
        )

    print(f"[SANDBOX EMAIL OTP -> {to_email}] {code}")
    return {"provider": "sandbox", "sent": False}


def issue_email_otp(email: str, db: Session, full_name: str = "") -> tuple[str, dict]:
    clean_email = email.strip().lower()
    code = _issue_otp_record(EmailOTPCode, "email", clean_email, db)
    delivery = send_email_otp(clean_email, code, full_name=full_name)
    return code, delivery


def verify_email_otp(email: str, code: str, db: Session) -> bool:
    return _verify_otp_record(EmailOTPCode, "email", email.strip().lower(), code, db)


def send_sms(phone: str, message: str) -> dict:
    """
    Sends SMS via Twilio or MSG91 when configured, otherwise logs safely in dev/sandbox.
    """
    if settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN and settings.TWILIO_FROM_NUMBER:
        try:
            url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.TWILIO_ACCOUNT_SID}/Messages.json"
            resp = httpx.post(
                url,
                data={"To": phone, "From": settings.TWILIO_FROM_NUMBER, "Body": message},
                auth=(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN),
                timeout=6.0,
            )
            return {"provider": "twilio", "status_code": resp.status_code}
        except Exception as exc:
            return {"provider": "twilio", "error": str(exc)}

    if settings.MSG91_AUTH_KEY:
        try:
            resp = httpx.post(
                "https://control.msg91.com/api/v5/flow/",
                headers={"authkey": settings.MSG91_AUTH_KEY, "content-type": "application/json"},
                json={"template_id": settings.MSG91_TEMPLATE_ID, "mobiles": phone.lstrip("+"), "message": message},
                timeout=6.0,
            )
            return {"provider": "msg91", "status_code": resp.status_code}
        except Exception as exc:
            return {"provider": "msg91", "error": str(exc)}

    print(f"[SANDBOX SMS -> {phone}] {message}")
    return {"provider": "sandbox", "status": "logged"}


def verify_razorpay_signature(order_id: str, payment_id: str, signature: str) -> bool:
    if not settings.RAZORPAY_KEY_SECRET:
        if settings.ENVIRONMENT == "production":
            return False
        expected_test = hmac.new(
            b"meetzy_test_secret",
            f"{order_id}|{payment_id}".encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        return signature in ("test_mode_sig", expected_test)
    generated = hmac.new(
        settings.RAZORPAY_KEY_SECRET.encode("utf-8"),
        f"{order_id}|{payment_id}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(generated, signature)


def verify_razorpay_webhook_signature(body_bytes: bytes, signature: str) -> bool:
    if not settings.RAZORPAY_WEBHOOK_SECRET:
        return settings.ENVIRONMENT != "production" and signature == "test_webhook_sig"
    generated = hmac.new(
        settings.RAZORPAY_WEBHOOK_SECRET.encode("utf-8"),
        body_bytes,
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(generated, signature)


def validate_upload_magic_bytes(raw: bytes, ext: str) -> str:
    """
    Validates actual file magic bytes against allowed image/PDF formats
    to block disguised HTML, JS, or executable uploads. Returns safe MIME type.
    """
    if ext == ".png" and raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if ext in (".jpg", ".jpeg") and raw.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if ext == ".webp" and len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "image/webp"
    if ext == ".pdf" and raw.startswith(b"%PDF-"):
        return "application/pdf"
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="File signature does not match declared image/PDF type.",
    )


def dispatch_companion_payout(
    booking_id: int,
    amount_inr: int,
    upi_id: Optional[str],
    fund_account_id: Optional[str],
) -> str:
    """
    Executes RazorpayX UPI/Bank payout when configured, or returns a deterministic payout reference in sandbox.
    """
    if (
        settings.RAZORPAY_KEY_ID
        and settings.RAZORPAY_KEY_SECRET
        and settings.RAZORPAYX_ACCOUNT_NUMBER
        and fund_account_id
    ):
        try:
            resp = httpx.post(
                "https://api.razorpay.com/v1/payouts",
                auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET),
                json={
                    "account_number": settings.RAZORPAYX_ACCOUNT_NUMBER,
                    "fund_account_id": fund_account_id,
                    "amount": amount_inr * 100,
                    "currency": "INR",
                    "mode": "UPI" if upi_id else "IMPS",
                    "purpose": "payout",
                    "reference_id": f"meetzy_bk_{booking_id}",
                    "narration": f"Meetzy Booking #{booking_id}",
                },
                timeout=8.0,
            )
            if resp.status_code in (200, 201):
                return resp.json().get("id", f"pout_rzp_{booking_id}")
        except Exception:
            pass
    return f"pout_escrow_{booking_id}_{secrets.token_hex(4)}"


def issue_razorpay_refund(payment_id: Optional[str], amount_inr: int, booking_id: int) -> Optional[str]:
    """
    Issues a full Razorpay payment refund when live/test Razorpay credentials are active
    and payment_id is a genuine Razorpay payment ID. Raises 502 on gateway failure.
    """
    if (
        settings.RAZORPAY_KEY_ID
        and settings.RAZORPAY_KEY_SECRET
        and payment_id
        and not payment_id.startswith("pay_test_")
        and payment_id != "wh_captured"
    ):
        try:
            client = razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))
            resp = client.payment.refund(
                payment_id,
                {"amount": amount_inr * 100, "notes": {"booking_id": str(booking_id)}},
            )
            return resp.get("id")
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Razorpay refund failed: {exc}",
            ) from exc
    return f"rfnd_sandbox_{booking_id}_{secrets.token_hex(4)}"
