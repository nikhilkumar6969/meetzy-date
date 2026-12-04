# Meetzy — Security Audit Report

## Scope & Methodology
Reviewed authentication, session/JWT handling, file uploads, WebSockets, SQLAlchemy ORM queries, payment signature & webhook verification, CORS, rate limiting, privacy/DPDP controls, and admin privilege boundaries.

---

## Controls Verified & Implemented

1. **Authentication & Password Storage (`backend/app/security.py`, `backend/app/routers/auth.py`)**:
   - Passwords hashed using `PBKDF2-HMAC-SHA256` with 120,000 iterations and per-user 16-byte random salt (`secrets.token_hex(16)`), verified with constant-time `hmac.compare_digest`.
   - JWTs signed with `HS256`, short expiration (`JWT_EXPIRE_MINUTES`), and production startup guard blocking default `JWT_SECRET` or secrets `< 32` characters (`settings.validate_production()`).
   - 1-click demo login (`/api/auth/demo-login`) returns `HTTP 403` whenever `ENABLE_DEMO_MODE=false`.
   - Sliding-window rate limiting applied to `/api/auth/register`, `/api/auth/login`, `/api/auth/send-otp`, and `/api/auth/verify-otp`.

2. **Authorization & IDOR Prevention (`backend/app/deps.py`, `chat_safety.py`, `admin.py`)**:
   - **Fixed WebSocket IDOR**: `/ws/chat/{booking_id}` verifies JWT, checks active/non-suspended/non-banned status, calls `_verify_booking_participant`, and enforces `UserBlock` checks.
   - Admin endpoints strictly enforce `require_admin` (`user.role == "admin"`).
   - Booking endpoints verify ownership (`client_id` or `companion.user_id`) and enforce `require_verified_user` (`id_verified == True`) before allowing any booking request.

3. **File Upload & Privacy Protection (`auth.py`, `admin.py`)**:
   - **Fixed Malicious Upload Risk**: Validates both file extension (`.png`, `.jpg`, `.jpeg`, `.webp`, `.pdf`), max size (`5 MB`), AND binary magic bytes (`validate_upload_magic_bytes`).
   - KYC ID and selfie images are written to `private_uploads/` (not statically mounted) and served exclusively to authenticated Admins via `GET /api/admin/verifications/{id}/file/{kind}` with `X-Content-Type-Options: nosniff`.

4. **Injection, XSS & Transport Headers (`main.py`, `database.py`, `frontend/`)**:
   - SQL Injection: All queries use SQLAlchemy 2.0 ORM parameter binding; zero raw SQL string interpolation.
   - XSS: React escapes all rendered text; no `dangerouslySetInnerHTML` anywhere in `frontend/src/`.
   - HTTP Security Headers middleware sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.

5. **Payment Security (`bookings_payments.py`)**:
   - Pricing (`total = hourly_rate * hours`, 15% platform fee, 85% companion payout) is calculated strictly server-side — client amounts are never trusted.
   - Payment capture requires HMAC-SHA256 verification on `/api/payments/verify` and `X-Razorpay-Signature` verification on `/api/payments/webhook`.

---

## Remaining Security Recommendations Before Multi-Instance Scaling
1. Replace in-memory `_RATE_BUCKETS` and `ConnectionManager` with **Redis** if running multiple backend replicas.
2. Move `private_uploads/` to encrypted **AWS S3 / Cloudflare R2** with bucket-level block-public-access in multi-node cloud deployments.
3. Terminate TLS (HTTPS/WSS) via Nginx/Cloudflare/ALB and configure strict `Content-Security-Policy` headers allowing `checkout.razorpay.com`.
