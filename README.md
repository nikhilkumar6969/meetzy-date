# Meetzy — India-First Platonic Companionship Marketplace

Meetzy is a full-stack web application (React + Vite + Tailwind CSS PWA + FastAPI + PostgreSQL/SQLite) where verified adults (18+) in Jagdalpur (Bastar, Chhattisgarh) book friendly, platonic companions for coffee, movies, city walks, festivals, and wedding plus-ones.

> **Strictly Platonic (18+ Only):** Meetzy is NOT a dating, romantic, or escort service. Public meeting places are mandatory, ID verification is required on both sides, and payments are held in Razorpay escrow until meeting completion.

## Architecture & Directory Structure

- `frontend/` — React 19 + Vite + Tailwind CSS v4 installable PWA (`manifest.webmanifest` + `sw.js`), Razorpay Checkout loader, WAI-ARIA interactive "How It Works" stepper, DPDP Privacy & Terms pages, and Admin Member Operations UI
- `backend/` — FastAPI + SQLAlchemy 2.0 + WebSocket chat + Razorpay Orders/Webhooks/RazorpayX Payouts + Twilio/MSG91 SMS + asyncio 15-min/24h safety & escrow sweep
- `docker-compose.yml` — Production stack (PostgreSQL 16 + FastAPI + Nginx reverse proxy)
- `.env.example` — Environment configuration template

## Database Tables (`backend/app/models.py`)

`users`, `companion_profiles`, `availability`, `bookings`, `payments`, `escrow`, `messages`, `reviews`, `reports`, `disputes`, `id_verifications`, `emergency_contacts`, `otp_codes`, `audit_logs`

## Local Development Quick Start

### 1. Start the Backend (FastAPI)

```powershell
cd backend
uv venv --python 3.12 .venv
uv pip install -r requirements.txt
copy ..\.env.example .env
.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

### 2. Start the Frontend (React + Vite PWA)

```powershell
cd frontend
npm install
npm run dev
```

## Production Real-Money Deployment (`docker-compose.yml`)

1. Copy `.env.example` to `.env` and set:
   - `ENVIRONMENT=production`
   - `ENABLE_DEMO_MODE=false`
   - `ENABLE_SEED_DATA=false`
   - `JWT_SECRET` to a 32+ character cryptographically random secret
   - `CORS_ORIGINS=https://your-domain.in`
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and `RAZORPAYX_ACCOUNT_NUMBER`
   - `TWILIO_*` or `MSG91_*` credentials for live Indian SMS OTP & panic alerts
2. Run:
   ```bash
   docker compose up --build -d
   ```
3. Point Razorpay Dashboard webhooks (`payment.captured`, `refund.processed`) to `https://your-domain.in/api/payments/webhook`.

## Running Backend Tests

```powershell
cd backend
.venv\Scripts\pytest.exe -v
```
