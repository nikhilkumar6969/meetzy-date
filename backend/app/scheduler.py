import asyncio
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from .database import SessionLocal
from .models import Booking, CompanionProfile, Dispute, EmergencyContact, Escrow, Report, User
from .security import dispatch_companion_payout, send_sms


def run_safety_and_escrow_sweep(db: Session, now: datetime | None = None) -> dict:
    """
    Runs two critical background checks:
    1. Triggers missed 15-minute check-in SMS + admin report for active meetups.
    2. Auto-releases held escrow 24 hours after completion if no dispute was opened.
    """
    now = now or datetime.now(timezone.utc)
    checkin_alerts = 0
    escrows_released = 0

    # 1. 15-minute post-start check-in watchdog
    active_bookings = (
        db.query(Booking)
        .filter(
            Booking.status == "in_progress",
            Booking.checkin_confirmed.is_(False),
            Booking.checkin_alerted.is_(False),
            Booking.started_at.isnot(None),
        )
        .all()
    )
    for b in active_bookings:
        started = b.started_at
        if started.tzinfo is None:
            started = started.replace(tzinfo=timezone.utc)
        if now - started >= timedelta(minutes=15):
            b.checkin_alerted = True
            client = db.query(User).filter(User.id == b.client_id).first()
            comp = db.query(CompanionProfile).filter(CompanionProfile.id == b.companion_id).first()
            for uid in [u for u in (b.client_id, comp.user_id if comp else None) if u]:
                ec = db.query(EmergencyContact).filter(EmergencyContact.user_id == uid).first()
                if ec and ec.phone:
                    send_sms(
                        ec.phone,
                        f"MEETZY 15-MIN AUTO ALERT: No check-in reply for booking #{b.id} at {b.meeting_place}.",
                    )
            db.add(
                Report(
                    reporter_id=None,
                    reported_user_id=b.client_id,
                    booking_id=b.id,
                    category="checkin_timeout",
                    details=(
                        f"Automatic 15-min watchdog alert for booking #{b.id} "
                        f"({client.full_name if client else 'Client'} at {b.meeting_place})."
                    ),
                    status="open",
                )
            )
            checkin_alerts += 1

    # 2. 24-hour post-completion escrow auto-release
    completed_bookings = (
        db.query(Booking)
        .filter(Booking.status == "completed", Booking.completed_at.isnot(None))
        .all()
    )
    for b in completed_bookings:
        completed = b.completed_at
        if completed.tzinfo is None:
            completed = completed.replace(tzinfo=timezone.utc)
        if now - completed < timedelta(hours=24):
            continue
        open_dispute = (
            db.query(Dispute).filter(Dispute.booking_id == b.id, Dispute.status == "open").first()
        )
        if open_dispute:
            continue
        escrow = (
            db.query(Escrow).filter(Escrow.booking_id == b.id, Escrow.status == "held").first()
        )
        if escrow:
            comp = db.query(CompanionProfile).filter(CompanionProfile.id == b.companion_id).first()
            payout_ref = dispatch_companion_payout(
                booking_id=b.id,
                amount_inr=escrow.companion_amount_inr,
                upi_id=comp.upi_id if comp else None,
                fund_account_id=comp.razorpay_fund_account_id if comp else None,
            )
            escrow.status = "released"
            escrow.payout_reference = payout_ref
            escrow.released_at = now
            escrows_released += 1

    if checkin_alerts or escrows_released:
        db.commit()

    return {"checkin_alerts": checkin_alerts, "escrows_released": escrows_released}


async def background_sweep_loop(stop_event: asyncio.Event) -> None:
    while not stop_event.is_set():
        db = SessionLocal()
        try:
            run_safety_and_escrow_sweep(db)
        except Exception as exc:
            print(f"[Background sweep warning] {exc}")
        finally:
            db.close()

        try:
            await asyncio.wait_for(stop_event.wait(), timeout=60.0)
        except asyncio.TimeoutError:
            continue
