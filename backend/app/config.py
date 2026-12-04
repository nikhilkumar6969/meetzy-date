import os
from typing import List
from dotenv import load_dotenv

load_dotenv()


def _parse_bool(val: str, default: bool) -> bool:
    if val is None or val == "":
        return default
    return val.strip().lower() in ("1", "true", "yes", "on")


class Settings:
    APP_NAME: str = "Meetzy API"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development").strip().lower()
    APP_DOMAIN: str = os.getenv("APP_DOMAIN", "localhost")
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./meetzy.db")

    JWT_SECRET: str = os.getenv("JWT_SECRET", "dev-meetzy-secret-change-in-production-2026")
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", "1440"))

    ENABLE_DEMO_MODE: bool = _parse_bool(
        os.getenv("ENABLE_DEMO_MODE", ""),
        default=False,
    )
    ENABLE_SEED_DATA: bool = _parse_bool(
        os.getenv("ENABLE_SEED_DATA", ""),
        default=True,
    )

    CORS_ORIGINS: List[str] = [
        o.strip()
        for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
        if o.strip()
    ]

    PLATFORM_FEE_RATE: float = 0.15
    COMPANION_PAYOUT_RATE: float = 0.85

    RAZORPAY_KEY_ID: str = os.getenv("RAZORPAY_KEY_ID", "")
    RAZORPAY_KEY_SECRET: str = os.getenv("RAZORPAY_KEY_SECRET", "")
    RAZORPAY_WEBHOOK_SECRET: str = os.getenv("RAZORPAY_WEBHOOK_SECRET", "")
    RAZORPAYX_ACCOUNT_NUMBER: str = os.getenv("RAZORPAYX_ACCOUNT_NUMBER", "")

    TWILIO_ACCOUNT_SID: str = os.getenv("TWILIO_ACCOUNT_SID", "")
    TWILIO_AUTH_TOKEN: str = os.getenv("TWILIO_AUTH_TOKEN", "")
    TWILIO_FROM_NUMBER: str = os.getenv("TWILIO_FROM_NUMBER", "")

    MSG91_AUTH_KEY: str = os.getenv("MSG91_AUTH_KEY", "")
    MSG91_TEMPLATE_ID: str = os.getenv("MSG91_TEMPLATE_ID", "")

    SMTP_HOST: str = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USER: str = os.getenv("SMTP_USER", "").strip()
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "").strip()
    SMTP_FROM_EMAIL: str = os.getenv("SMTP_FROM_EMAIL", "").strip()
    SMTP_USE_TLS: bool = _parse_bool(os.getenv("SMTP_USE_TLS", ""), default=True)

    PRIVATE_UPLOAD_DIR: str = os.getenv("PRIVATE_UPLOAD_DIR", os.getenv("UPLOAD_DIR", "private_uploads"))

    def validate_production(self) -> None:
        if self.ENVIRONMENT == "production":
            if "dev-meetzy-secret" in self.JWT_SECRET or len(self.JWT_SECRET) < 32:
                raise RuntimeError(
                    "Production startup blocked: JWT_SECRET must be set to a strong random string (>= 32 chars)."
                )
            if "*" in self.CORS_ORIGINS:
                raise RuntimeError("Production startup blocked: CORS_ORIGINS cannot contain '*' with credentials.")


settings = Settings()
