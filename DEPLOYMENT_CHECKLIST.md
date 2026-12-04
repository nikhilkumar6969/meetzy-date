# Meetzy — Production Deployment Checklist & Runbook

## 1. Run Locally (Development / QA)

### Backend (FastAPI)
```powershell
cd backend
uv venv --python 3.12 .venv
uv pip install -r requirements.txt
copy ..\.env.example .env
.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
```

### Frontend (React + Vite PWA)
```powershell
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

---

## 2. Deploy to Production (`docker-compose.yml`)

### Pre-Flight Environment Variables (`.env`)
- [ ] `ENVIRONMENT=production`
- [ ] `ENABLE_DEMO_MODE=false`
- [ ] `ENABLE_SEED_DATA=false`
- [ ] `APP_DOMAIN=meetzy.in` (your production domain)
- [ ] `JWT_SECRET=<32+ character cryptographically random secret>`
- [ ] `POSTGRES_PASSWORD=<strong database password>`
- [ ] `CORS_ORIGINS=https://meetzy.in,https://www.meetzy.in`
- [ ] `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAYX_ACCOUNT_NUMBER`
- [ ] `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (or `MSG91_AUTH_KEY` + `MSG91_TEMPLATE_ID`)

### Launch Commands
```bash
docker compose up --build -d
```

### Post-Launch Verification Checklist
- [ ] Put HTTPS/TLS termination (Cloudflare / Nginx + Certbot / Load Balancer) in front of port `80` and enforce HSTS.
- [ ] Configure Razorpay Dashboard Webhook URL to `https://meetzy.in/api/payments/webhook` for `payment.captured` and `refund.processed`.
- [ ] Create your first production Admin account directly in PostgreSQL or via a one-off CLI script (do **not** enable `ENABLE_DEMO_MODE`).
- [ ] Configure automated daily PostgreSQL `pg_dump` backups for `pg_data` volume and encrypted backup retention for `kyc_uploads`.
- [ ] For multi-worker horizontal scaling, set `uvicorn --workers 1` per container or wire Redis for WebSocket room fan-out and rate limiting.
- [ ] Set up error monitoring (Sentry DSN) and uptime checks on `GET /api/health`.
- [ ] Rollback strategy: Keep the previous tagged Docker image (`docker compose pull` / `tag`) and snapshot `pg_dump` before any schema migration.
