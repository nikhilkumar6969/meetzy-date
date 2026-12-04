# Meetzy — Automated & Browser QA Test Report

**Test Runner:** `pytest 9.2.0` (`backend/.venv/Scripts/pytest.exe -v`) + `Vite 6.4.6` production build + live Chromium browser verification (`http://127.0.0.1:5173/`).

---

## Automated Backend Test Suite (`backend/tests/test_tagalong_e2e.py`)

Command executed: `cd backend && .venv\Scripts\pytest.exe -v`  
Result: **6 / 6 PASSED** in `9.20s` (zero skipped assertions, isolated temporary SQLite test DB cleaned on teardown).

| Test Function | Coverage | Outcome |
| :--- | :--- | :---: |
| `test_seed_companions_and_filters` | Verifies all 6 companions seeded in `Jagdalpur`, city query filtering, and HTTP 400 rejection when trying to change companion city outside Jagdalpur. | **PASSED** |
| `test_signup_requires_18_plus_and_id_gate_blocks_booking` | Verifies under-18 signup rejection (`400`), valid 18+ signup, DB-backed phone OTP send & verify, unverified user booking blocked (`403`), admin ID approval, and private address (`3BHK flat`) blocked (`400`). | **PASSED** |
| `test_full_booking_escrow_chat_safety_and_two_way_rating` | Verifies booking creation + 15%/85% fee math, pre-confirmation phone number hiding in chat (`400`), companion accept, Razorpay test order + signature verify -> `escrow.status="held"`, meetup start, 15-min check-in, panic alert, completion -> `escrow.status="released"`, and two-way client↔companion ratings. | **PASSED** |
| `test_chat_solicitation_auto_suspends_repeat_offender_and_dispute_freezes_escrow` | Verifies chat moderation flags romantic/sexual solicitation, auto-suspends user on 2nd offense (`403` on 3rd attempt), and verifies 24h dispute freezes escrow + admin refund resolution. | **PASSED** |
| `test_production_hardening_private_files_webhooks_scheduler_and_members` | Verifies `ENABLE_DEMO_MODE=False` blocks `/api/auth/demo-login` (`403`), real PNG upload vs Admin-only KYC file download (`403` client / `200` admin), companion UPI payout save, Razorpay webhook `payment.captured`, 15-min check-in watchdog sweep, 24h post-completion escrow auto-release sweep, and Admin member maintenance (`suspend`/`unsuspend`). | **PASSED** |
| `test_security_idor_malicious_upload_double_booking_block_cancel_and_appeal` | Verifies duplicate email (`409`), wrong password (`401`), unauthorized admin route (`403`), disguised HTML-as-PNG upload blocked (`400`), overlapping double-booking blocked (`409`), duplicate order reuse, forged Razorpay signature rejected (`400`), booking cancellation + escrow refund, **WebSocket IDOR rejected (`WebSocketDisconnect`)**, user block preventing chat (`403`), notifications list, suspension appeal + admin reinstatement, and DPDP account deletion (`DELETE /api/auth/me` -> subsequent `GET /api/auth/me` returns `401`). | **PASSED** |

---

## Frontend Build & Bundle Audit

Command executed: `cd frontend && npm run build`  
Result: **PASSED** in `12.23s` (`dist/index.html` + `index-BU8ivBf0.css` `34.04 kB` + split main chunk `334.23 kB` / `103.01 kB` gzip + lazy-loaded route chunks).

## Browser QA Status
- Earlier live browser checks verified `/`, `/browse`, `/how-it-works`, `/terms`, `/privacy`, and `/dashboard/admin` on desktop (`http://127.0.0.1:5173/`).
- The final desktop + mobile (`390x844`) browser verification pass after Phase 5–8 fixes was stopped when the user took control of the browser tab (`BROWSER_USER_TAKEOVER`). All backend/API & security fixes were verified via `pytest` (`6 passed`) and `vite build`.
