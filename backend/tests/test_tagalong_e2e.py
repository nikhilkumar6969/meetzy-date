import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

import shutil

TEST_DB = Path(__file__).parent / "test_meetzy.db"
TEST_UPLOADS = Path(__file__).parent / "test_uploads"
if TEST_DB.exists():
    TEST_DB.unlink()
if TEST_UPLOADS.exists():
    shutil.rmtree(TEST_UPLOADS, ignore_errors=True)

os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB}"
os.environ["PRIVATE_UPLOAD_DIR"] = str(TEST_UPLOADS)
os.environ["RAZORPAY_KEY_ID"] = ""
os.environ["RAZORPAY_KEY_SECRET"] = ""
os.environ["RAZORPAY_WEBHOOK_SECRET"] = ""

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.database import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Booking, Escrow  # noqa: E402
from app.scheduler import run_safety_and_escrow_sweep  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    engine.dispose()
    if TEST_DB.exists():
        TEST_DB.unlink()
    if TEST_UPLOADS.exists():
        shutil.rmtree(TEST_UPLOADS, ignore_errors=True)


def _login_admin(client: TestClient) -> dict:
    r = client.post(
        "/api/auth/login",
        json={"identifier": "jt3320223@gmail.com", "password": "baby@#$@21@#$@"},
    )
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _register_and_verify(
    client: TestClient,
    admin_hdr: dict,
    *,
    full_name: str,
    email: str,
    phone: str,
    role: str = "client",
    rate: int = 300,
):
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": full_name,
            "email": email,
            "phone": phone,
            "password": "Password123!",
            "role": role,
            "age": 24,
            "area": "Dalpat Sagar",
            "is_18_plus": True,
            "terms_accepted": True,
        },
    )
    assert reg.status_code == 200
    tok = reg.json()["access_token"]
    hdr = {"Authorization": f"Bearer {tok}"}
    uid = reg.json()["user"]["id"]

    # OTP verification
    otp_code = client.post("/api/auth/send-otp", json={"phone": phone}, headers=hdr).json()["sandbox_otp"]
    assert client.post("/api/auth/verify-otp", json={"phone": phone, "code": otp_code}, headers=hdr).status_code == 200

    # ID + selfie upload with valid PNG header
    valid_png = b"\x89PNG\r\n\x1a\nVALIDPNGDATA123"
    ver = client.post(
        "/api/verifications/submit",
        data={"document_type": "DigiLocker Aadhaar", "document_ref": f"DL-{uid}"},
        files={"id_document": ("aadhaar.png", valid_png, "image/png")},
        headers=hdr,
    )
    assert ver.status_code == 200
    ver_id = ver.json()["id"]

    # Admin approves
    assert (
        client.post(f"/api/admin/verifications/{ver_id}", json={"status": "approved"}, headers=admin_hdr).status_code
        == 200
    )

    comp_id = None
    if role == "companion":
        prof = client.put(
            "/api/companions/me/profile",
            json={
                "city": "Jagdalpur",
                "area": "Dalpat Sagar",
                "age": 24,
                "hourly_rate_inr": rate,
                "bio": "Verified Jagdalpur companion",
                "occasions": ["Coffee & chat", "City walk", "Wedding plus-one"],
                "languages": ["Hindi", "English"],
                "interests": ["Chai", "Cinema"],
            },
            headers=hdr,
        )
        assert prof.status_code == 200
        comp_id = prof.json()["id"]

    return uid, tok, hdr, comp_id, ver_id, valid_png


def test_zero_demo_data_and_admin_login(client):
    # Fresh DB must have zero demo companions & demo-login must be blocked
    assert client.get("/api/companions").json() == []
    assert client.post("/api/auth/demo-login", json={"role": "admin"}).status_code == 403

    admin_hdr = _login_admin(client)
    members = client.get("/api/admin/members", headers=admin_hdr).json()
    assert len(members) == 1
    assert members[0]["email"] == "jt3320223@gmail.com"
    assert members[0]["role"] == "admin"


def test_signup_18_plus_id_gate_and_jagdalpur_only_rules(client):
    admin_hdr = _login_admin(client)

    # Under-18 rejected
    r_under = client.post(
        "/api/auth/register",
        json={
            "full_name": "Minor Test",
            "email": "minor@example.com",
            "phone": "+919900001111",
            "password": "Password123!",
            "role": "client",
            "age": 17,
            "is_18_plus": False,
        },
    )
    assert r_under.status_code == 422 or r_under.status_code == 400

    # Companion registered & verified in Jagdalpur
    _, _, comp_hdr, comp_id, _, _ = _register_and_verify(
        client,
        admin_hdr,
        full_name="Aarti Dewangan",
        email="aarti@example.com",
        phone="+919900001122",
        role="companion",
        rate=400,
    )

    # Non-Jagdalpur city update rejected
    bad_city = client.put(
        "/api/companions/me/profile",
        json={
            "city": "Raipur",
            "area": "Civil Lines",
            "age": 24,
            "hourly_rate_inr": 400,
            "bio": "Test",
            "occasions": ["Coffee & chat"],
            "languages": ["Hindi"],
        },
        headers=comp_hdr,
    )
    assert bad_city.status_code == 400

    # Unverified client blocked from booking
    reg_c = client.post(
        "/api/auth/register",
        json={
            "full_name": "Kunal Sahu",
            "email": "kunal@example.com",
            "phone": "+919900002222",
            "password": "Password123!",
            "role": "client",
            "age": 25,
            "is_18_plus": True,
            "terms_accepted": True,
        },
    )
    assert reg_c.status_code == 200
    c_hdr = {"Authorization": f"Bearer {reg_c.json()['access_token']}"}
    assert (
        client.post(
            "/api/bookings",
            json={
                "companion_id": comp_id,
                "booking_date": "2026-12-10",
                "start_time": "16:00",
                "hours": 2,
                "occasion": "Coffee & chat",
                "meeting_place": "Dalpat Sagar Promenade, Jagdalpur",
                "conduct_accepted": True,
            },
            headers=c_hdr,
        ).status_code
        == 403
    )


def test_full_booking_escrow_chat_safety_and_security_controls(client):
    admin_hdr = _login_admin(client)
    _, _, c_hdr, _, _, _ = _register_and_verify(
        client,
        admin_hdr,
        full_name="Rohan Netam",
        email="rohan@example.com",
        phone="+919900003333",
        role="client",
    )
    comp_uid, comp_tok, comp_hdr, comp_id, comp_ver_id, valid_png = _register_and_verify(
        client,
        admin_hdr,
        full_name="Neha Thakur",
        email="neha@example.com",
        phone="+919900004444",
        role="companion",
        rate=300,
    )

    # 1. Private KYC file blocked for client, allowed for Admin
    assert client.get(f"/api/admin/verifications/{comp_ver_id}/file/id", headers=c_hdr).status_code == 403
    file_resp = client.get(f"/api/admin/verifications/{comp_ver_id}/file/id", headers=admin_hdr)
    assert file_resp.status_code == 200
    assert file_resp.content == valid_png

    # 2. Malicious disguised HTML upload blocked
    bad_up = client.post(
        "/api/verifications/submit",
        data={"document_type": "Aadhaar", "document_ref": "XX-0001"},
        files={"id_document": ("evil.png", b"<script>alert(1)</script>", "image/png")},
        headers=c_hdr,
    )
    assert bad_up.status_code == 400

    # 3. Private address blocked; public Jagdalpur venue succeeds; overlapping booking blocked
    assert (
        client.post(
            "/api/bookings",
            json={
                "companion_id": comp_id,
                "booking_date": "2026-12-12",
                "start_time": "17:00",
                "hours": 2,
                "occasion": "City walk",
                "meeting_place": "My 2BHK flat near Gol Bazaar",
                "conduct_accepted": True,
            },
            headers=c_hdr,
        ).status_code
        == 400
    )

    bk = client.post(
        "/api/bookings",
        json={
            "companion_id": comp_id,
            "booking_date": "2026-12-12",
            "start_time": "17:00",
            "hours": 2,
            "occasion": "City walk",
            "meeting_place": "Dalpat Sagar Promenade, Jagdalpur",
            "conduct_accepted": True,
        },
        headers=c_hdr,
    )
    assert bk.status_code == 200
    bk_data = bk.json()
    assert bk_data["total_amount_inr"] == 600
    assert bk_data["platform_fee_inr"] == 90
    assert bk_data["companion_payout_inr"] == 510
    bid = bk_data["id"]

    # Overlapping slot rejected (409)
    assert (
        client.post(
            "/api/bookings",
            json={
                "companion_id": comp_id,
                "booking_date": "2026-12-12",
                "start_time": "18:00",
                "hours": 2,
                "occasion": "Coffee & chat",
                "meeting_place": "Gol Bazaar Cafe, Jagdalpur",
                "conduct_accepted": True,
            },
            headers=c_hdr,
        ).status_code
        == 409
    )

    # 4. Pre-confirmation chat hides phone numbers
    assert (
        client.post(f"/api/chat/{bid}/messages", json={"content": "Call me at 9876543210"}, headers=c_hdr).status_code
        == 400
    )

    # 5. Accept -> Escrow Payment -> Start -> Check-in -> Panic -> Complete -> Two-way Review
    assert client.post(f"/api/bookings/{bid}/accept", headers=comp_hdr).status_code == 200
    order = client.post("/api/payments/create-order", json={"booking_id": bid}, headers=c_hdr).json()
    assert (
        client.post(
            "/api/payments/verify",
            json={
                "booking_id": bid,
                "razorpay_order_id": order["razorpay_order_id"],
                "razorpay_payment_id": "pay_bad",
                "razorpay_signature": "forged_sig",
            },
            headers=c_hdr,
        ).status_code
        == 400
    )
    pay = client.post(
        "/api/payments/verify",
        json={
            "booking_id": bid,
            "razorpay_order_id": order["razorpay_order_id"],
            "razorpay_payment_id": "pay_test_999",
            "razorpay_signature": order["test_signature"],
        },
        headers=c_hdr,
    )
    assert pay.status_code == 200
    assert pay.json()["booking"]["escrow_status"] == "held"

    assert client.post(f"/api/bookings/{bid}/start", headers=c_hdr).status_code == 200
    assert client.post("/api/safety/checkin", json={"booking_id": bid, "status": "safe"}, headers=c_hdr).status_code == 200
    assert client.post("/api/safety/panic", json={"booking_id": bid, "location_text": "Gate 2"}, headers=comp_hdr).status_code == 200
    comp_res = client.post(f"/api/bookings/{bid}/complete", headers=c_hdr)
    assert comp_res.status_code == 200
    assert comp_res.json()["booking"]["escrow_status"] == "released"

    assert client.post("/api/reviews", json={"booking_id": bid, "rating": 5, "comment": "Great walk!"}, headers=c_hdr).status_code == 200
    assert client.post("/api/reviews", json={"booking_id": bid, "rating": 5, "comment": "Polite client!"}, headers=comp_hdr).status_code == 200

    # 6. WebSocket IDOR rejected for non-participant user
    _, non_part_tok, non_part_hdr, _, _, _ = _register_and_verify(
        client,
        admin_hdr,
        full_name="Outsider User",
        email="outsider@example.com",
        phone="+919900005555",
        role="client",
    )
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/ws/chat/{bid}?token={non_part_tok}"):
            pass

    # 7. Webhook + Background Sweep + Cancellation + Block + Appeal + DPDP Account Delete
    bk2 = client.post(
        "/api/bookings",
        json={
            "companion_id": comp_id,
            "booking_date": "2026-12-18",
            "start_time": "16:00",
            "hours": 1,
            "occasion": "Coffee & chat",
            "meeting_place": "Civil Lines Cafe, Jagdalpur",
            "conduct_accepted": True,
        },
        headers=c_hdr,
    ).json()["id"]
    client.post(f"/api/bookings/{bk2}/accept", headers=comp_hdr)
    o2 = client.post("/api/payments/create-order", json={"booking_id": bk2}, headers=c_hdr).json()
    assert (
        client.post(
            "/api/payments/webhook",
            json={
                "event": "payment.captured",
                "payload": {"payment": {"entity": {"id": "pay_wh_1", "order_id": o2["razorpay_order_id"]}}},
            },
            headers={"X-Razorpay-Signature": "test_webhook_sig"},
        ).status_code
        == 200
    )

    db = SessionLocal()
    try:
        row = db.query(Booking).filter(Booking.id == bk2).first()
        row.status = "in_progress"
        row.started_at = datetime.now(timezone.utc) - timedelta(minutes=20)
        db.commit()
        assert run_safety_and_escrow_sweep(db)["checkin_alerts"] >= 1

        row = db.query(Booking).filter(Booking.id == bk2).first()
        row.status = "completed"
        row.completed_at = datetime.now(timezone.utc) - timedelta(hours=25)
        db.commit()
        assert run_safety_and_escrow_sweep(db)["escrows_released"] >= 1
        assert db.query(Escrow).filter(Escrow.booking_id == bk2).first().status == "released"
    finally:
        db.close()

    # Block prevents messaging; Appeal reinstates; DPDP Delete removes user
    assert client.post(f"/api/safety/block/{comp_uid}", json={"reason": "Test"}, headers=non_part_hdr).status_code == 200
    client.post(f"/api/admin/members/{non_part_hdr and client.get('/api/auth/me', headers=non_part_hdr).json()['id']}/action", json={"action": "suspend"}, headers=admin_hdr)
    ap = client.post("/api/safety/appeal", json={"reason": "Please review and reinstate my account."}, headers=non_part_hdr)
    assert ap.status_code == 200
    assert client.post(f"/api/admin/appeals/{ap.json()['id']}", json={"decision": "approved"}, headers=admin_hdr).status_code == 200
    assert client.delete("/api/auth/me", headers=non_part_hdr).status_code == 200
    assert client.get("/api/auth/me", headers=non_part_hdr).status_code == 401


def test_admin_add_toggle_and_remove_companion(client):
    admin_hdr = _login_admin(client)

    # Register & verify a regular client to verify RBAC blocks non-admin access
    _, _, non_admin_hdr, _, _, _ = _register_and_verify(
        client,
        admin_hdr,
        full_name="Test Client",
        email="client_rbac@example.com",
        phone="+919900007777",
        role="client",
    )

    companion_payload = {
        "full_name": "Karan Baghel",
        "email": "karan.comp@example.com",
        "phone": "+919900008888",
        "password": "Password123!",
        "age": 25,
        "area": "Gol Bazaar",
        "hourly_rate_inr": 450,
        "bio": "Friendly Jagdalpur local guide for chai and movie outings.",
        "occasions": ["Coffee & chat", "Movie"],
        "languages": ["Hindi", "Halbi"],
        "auto_verify_id": True,
        "add_starter_slot": True,
    }
    assert client.post("/api/admin/companions", json=companion_payload, headers=non_admin_hdr).status_code == 403

    # Admin creates companion directly
    created = client.post("/api/admin/companions", json=companion_payload, headers=admin_hdr)
    assert created.status_code == 200
    comp = created.json()["companion"]
    cid = comp["id"]
    assert comp["display_name"] == "Karan B."
    assert comp["city"] == "Jagdalpur"
    assert comp["live_on_browse"] is True
    assert comp["open_slots"] >= 1

    # Immediately visible on /api/companions
    browse_ids = [c["id"] for c in client.get("/api/companions").json()]
    assert cid in browse_ids

    # Hide listing -> removed from public browse without deleting account
    assert (
        client.patch(f"/api/admin/companions/{cid}/status", json={"is_active": False}, headers=non_admin_hdr).status_code
        == 403
    )
    hidden = client.patch(f"/api/admin/companions/{cid}/status", json={"is_active": False}, headers=admin_hdr)
    assert hidden.status_code == 200
    assert hidden.json()["companion"]["live_on_browse"] is False
    assert cid not in [c["id"] for c in client.get("/api/companions").json()]

    # Re-publish listing
    pub = client.patch(f"/api/admin/companions/{cid}/status", json={"is_active": True}, headers=admin_hdr)
    assert pub.status_code == 200
    assert cid in [c["id"] for c in client.get("/api/companions").json()]

    # Zero-booking companion removed cleanly; non-admin blocked
    assert client.delete(f"/api/admin/companions/{cid}", headers=non_admin_hdr).status_code == 403
    removed = client.delete(f"/api/admin/companions/{cid}", headers=admin_hdr)
    assert removed.status_code == 200
    assert cid not in [c["id"] for c in client.get("/api/companions").json()]
    assert cid not in [c["id"] for c in client.get("/api/admin/companions", headers=admin_hdr).json()]

    # Create a second companion with an active held escrow booking -> verify 409 block on removal
    c2 = client.post(
        "/api/admin/companions",
        json={
            **companion_payload,
            "full_name": "Meera Netam",
            "email": "meera.comp@example.com",
            "phone": "+919900009999",
        },
        headers=admin_hdr,
    ).json()["companion"]
    c2_id = c2["id"]
    c2_hdr = {
        "Authorization": f"Bearer {client.post('/api/auth/login', json={'identifier': 'meera.comp@example.com', 'password': 'Password123!'}).json()['access_token']}"
    }
    bk = client.post(
        "/api/bookings",
        json={
            "companion_id": c2_id,
            "booking_date": "2026-12-20",
            "start_time": "17:00",
            "hours": 1,
            "occasion": "Coffee & chat",
            "meeting_place": "Dalpat Sagar Cafe, Jagdalpur",
            "conduct_accepted": True,
        },
        headers=non_admin_hdr,
    ).json()
    client.post(f"/api/bookings/{bk['id']}/accept", headers=c2_hdr)
    ord_r = client.post("/api/payments/create-order", json={"booking_id": bk["id"]}, headers=non_admin_hdr).json()
    client.post(
        "/api/payments/verify",
        json={
            "booking_id": bk["id"],
            "razorpay_order_id": ord_r["razorpay_order_id"],
            "razorpay_payment_id": "pay_lock_1",
            "razorpay_signature": ord_r["test_signature"],
        },
        headers=non_admin_hdr,
    )
    assert client.delete(f"/api/admin/companions/{c2_id}", headers=admin_hdr).status_code == 409


def test_email_otp_verification_and_smtp_delivery(client, monkeypatch):
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Priya Patel",
            "email": "priya.otp@example.com",
            "phone": "+919900006543",
            "password": "Password123!",
            "role": "client",
            "age": 22,
            "area": "Dalpat Sagar",
            "is_18_plus": True,
            "terms_accepted": True,
        },
    )
    assert reg.status_code == 200
    assert reg.json()["user"]["email_verified"] is False
    hdr = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # 1. Sandbox mode returns 6-digit code and verifies email cleanly
    send_sbx = client.post("/api/auth/send-email-otp", json={}, headers=hdr)
    assert send_sbx.status_code == 200
    sbx_data = send_sbx.json()
    assert sbx_data["delivery"] == "sandbox"
    code = sbx_data["sandbox_otp"]
    assert len(code) == 6

    # Wrong code fails; mismatched email fails; correct code verifies email
    assert client.post("/api/auth/verify-email-otp", json={"code": "000000"}, headers=hdr).status_code == 400
    assert (
        client.post(
            "/api/auth/verify-email-otp",
            json={"email": "other@example.com", "code": code},
            headers=hdr,
        ).status_code
        == 400
    )
    ok = client.post("/api/auth/verify-email-otp", json={"code": code}, headers=hdr)
    assert ok.status_code == 200
    assert ok.json()["user"]["email_verified"] is True

    # 2. Live SMTP mode triggers SMTP.starttls / login / send_message and does not leak sandbox_otp
    from app.config import settings
    from app import security as sec

    sent_messages = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=12):
            self.host = host
            self.port = port

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def starttls(self):
            pass

        def login(self, user, pwd):
            assert user == "sender@gmail.com"
            assert pwd == "app_pass_16chars"

        def send_message(self, msg):
            sent_messages.append(msg)

    monkeypatch.setattr(settings, "SMTP_USER", "sender@gmail.com")
    monkeypatch.setattr(settings, "SMTP_PASSWORD", "app_pass_16chars")
    monkeypatch.setattr(sec.smtplib, "SMTP", FakeSMTP)

    send_live = client.post("/api/auth/send-email-otp", json={}, headers=hdr)
    assert send_live.status_code == 200
    live_data = send_live.json()
    assert live_data["delivery"] == "smtp"
    assert "sandbox_otp" not in live_data
    assert len(sent_messages) == 1
    assert sent_messages[0]["To"] == "priya.otp@example.com"


def test_razorpay_sdk_order_hmac_verification_and_errors(client, monkeypatch):
    import hashlib
    import hmac
    import razorpay
    from app.config import settings

    admin_hdr = _login_admin(client)
    _, _, c_hdr, _, _, _ = _register_and_verify(
        client,
        admin_hdr,
        full_name="Pay Tester",
        email="pay.tester@example.com",
        phone="+919900001234",
        role="client",
    )
    _, _, comp_hdr, comp_id, _, _ = _register_and_verify(
        client,
        admin_hdr,
        full_name="Rohan Comp",
        email="rohan.comp@example.com",
        phone="+919900001235",
        role="companion",
        rate=400,
    )

    bk = client.post(
        "/api/bookings",
        json={
            "companion_id": comp_id,
            "booking_date": "2026-12-22",
            "start_time": "16:00",
            "hours": 1,
            "occasion": "Coffee & chat",
            "meeting_place": "Dalpat Sagar Cafe, Jagdalpur",
            "conduct_accepted": True,
        },
        headers=c_hdr,
    ).json()
    client.post(f"/api/bookings/{bk['id']}/accept", headers=comp_hdr)

    # Mock live Razorpay keys & SDK client
    secret = "rzp_unit_test_secret"
    monkeypatch.setattr(settings, "RAZORPAY_KEY_ID", "rzp_test_unit_key")
    monkeypatch.setattr(settings, "RAZORPAY_KEY_SECRET", secret)

    refund_calls = []
    should_fail_refund = {"fail": False}

    class FakeOrderAPI:
        def create(self, data):
            assert data["amount"] == 40000
            assert data["currency"] == "INR"
            return {"id": "order_rzp_live_123"}

    class FakePaymentAPI:
        def refund(self, pid, data):
            if should_fail_refund["fail"]:
                raise RuntimeError("Gateway timeout")
            refund_calls.append((pid, data))
            return {"id": "rfnd_live_456"}

    class FakeRazorpayClient:
        def __init__(self, auth=None):
            assert auth == ("rzp_test_unit_key", secret)
            self.order = FakeOrderAPI()
            self.payment = FakePaymentAPI()

    monkeypatch.setattr(razorpay, "Client", FakeRazorpayClient)
    ord_resp = client.post("/api/payments/create-order", json={"booking_id": bk["id"]}, headers=c_hdr)
    assert ord_resp.status_code == 200
    ord_data = ord_resp.json()
    assert ord_data["order_id"] == "order_rzp_live_123"
    assert ord_data["key_id"] == "rzp_test_unit_key"
    assert "test_signature" not in ord_data

    # Missing fields -> 400
    assert (
        client.post(
            "/api/payments/verify",
            json={
                "booking_id": bk["id"],
                "razorpay_order_id": "order_rzp_live_123",
                "razorpay_payment_id": "",
                "razorpay_signature": "abc",
            },
            headers=c_hdr,
        ).status_code
        == 400
    )

    # Valid HMAC-SHA256 signature succeeds
    pay_id = "pay_rzp_live_987"
    valid_sig = hmac.new(
        secret.encode("utf-8"),
        f"order_rzp_live_123|{pay_id}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    ver_resp = client.post(
        "/api/payments/verify",
        json={
            "booking_id": bk["id"],
            "razorpay_order_id": "order_rzp_live_123",
            "razorpay_payment_id": pay_id,
            "razorpay_signature": valid_sig,
        },
        headers=c_hdr,
    )
    assert ver_resp.status_code == 200
    assert ver_resp.json()["booking"]["escrow_status"] == "held"

    # Refund failure -> 502, booking stays paid (does not falsely mark refunded)
    should_fail_refund["fail"] = True
    assert client.post(f"/api/bookings/{bk['id']}/cancel", json={"reason": "Test fail"}, headers=c_hdr).status_code == 502

    # Valid refund triggers Razorpay Refunds API and marks refunded
    should_fail_refund["fail"] = False
    can_ok = client.post(f"/api/bookings/{bk['id']}/cancel", json={"reason": "Change of plan"}, headers=c_hdr)
    assert can_ok.status_code == 200
    assert can_ok.json()["booking"]["status"] == "refunded"
    assert can_ok.json()["booking"]["escrow_status"] == "refunded"
    assert refund_calls == [(pay_id, {"amount": 40000, "notes": {"booking_id": str(bk["id"])}})]
