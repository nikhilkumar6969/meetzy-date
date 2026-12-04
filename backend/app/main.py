import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text
from .config import settings
from .database import Base, SessionLocal, engine
from .routers import admin, auth, bookings_payments, chat_safety, companions
from .scheduler import background_sweep_loop
from .seed import ensure_admin_user


def _ensure_column_migrations() -> None:
    inspector = inspect(engine)
    if "users" in inspector.get_table_names():
        cols = {col["name"] for col in inspector.get_columns("users")}
        if "email_verified" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE users ADD COLUMN email_verified BOOLEAN NOT NULL DEFAULT 0"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.validate_production()
    Base.metadata.create_all(bind=engine)
    _ensure_column_migrations()
    Path(settings.PRIVATE_UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    db = SessionLocal()
    try:
        ensure_admin_user(db)
    finally:
        db.close()

    stop_event = asyncio.Event()
    sweep_task = asyncio.create_task(background_sweep_loop(stop_event))
    try:
        yield
    finally:
        stop_event.set()
        sweep_task.cancel()
        try:
            await sweep_task
        except asyncio.CancelledError:
            pass


app = FastAPI(title=settings.APP_NAME, version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "otp-credentials=(self), geolocation=(self)")
    return response


app.include_router(auth.router)
app.include_router(companions.router)
app.include_router(bookings_payments.router)
app.include_router(chat_safety.router)
app.include_router(admin.router)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "Meetzy API",
        "environment": settings.ENVIRONMENT,
        "platonic_only": True,
    }
