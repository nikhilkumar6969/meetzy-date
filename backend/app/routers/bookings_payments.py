from datetime import datetime, timezone
import json
import secrets
import httpx
import razorpay
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy.orm import Session
from ..config import settings
from ..database import get_db
from ..deps import require_active_user, require_verified_user
from ..models import (
    Booking,
    CompanionProfile,
    Dispute,
    Escrow,
    Notification,
    Payment,
    Report,
    Review,
    User,
    UserBlock,
)
from ..safety_engine import validate_public_meeting_place
from ..schemas import (
    BookingCancelRequest,
    BookingCreate,
    CreateOrderRequest,
    ReviewCreate,
    VerifyPaymentRequest,
)
from ..security import (
    dispatch_companion_payout,
    issue_razorpay_refund,
    verify_razorpay_signature,
    verify_razorpay_webhook_signature,
)

router = APIRouter(prefix="/api", tags=["bookings-payments"])


def _notify(db: Session, user_id: int, title: str, body: str, link: str = "/dashboard/client") -> None:
    db.add(Notification(user_id=user_id, title=title, body=body, link=link))


def _time_to_minutes(hhmm: str) -> int:
    try:
        parts = hhmm.strip().split(":")
        return int(parts[0]) * 60 + int(parts[1])
    except Exception:
        return 0


def serialize_booking(b: Booking, db: Session) -> dict:
    client = db.query(User).filter(User.id == b.client_id).first()
    comp = db.query(CompanionProfile).filter(CompanionProfile.id == b.companion_id).first()
    escrow = db.query(Escrow).filter(Escrow.booking_id == b.id).first()
    return {
        "id": b.id,
        "client_id": b.client_id,
        "client_name": client.full_name if client else "Client",
        "companion_id": b.companion_id,
        "companion_user_id": comp.user_id if comp else None,
        "companion_name": comp.display_name if comp else "Companion",
        "booking_date": b.booking_date,
        "start_time": b.start_time,
        "hours": b.hours,
        "occasion": b.occasion,
        "meeting_place": b.meeting_place,
        "total_amount_inr": b.total_amount_inr,
        "platform_fee_inr": b.platform_fee_inr,
        "companion_payout_inr": b.companion_payout_inr,
        "status": b.status,
        "escrow_status": escrow.status if escrow else "unpaid",
        "payout_reference": escrow.payout_reference if escrow else None,
        "started_at": b.started_at.isoformat() if b.started_at else None,
        "completed_at": b.completed_at.isoformat() if b.completed_at else None,
        "checkin_confirmed": b.checkin_confirmed,
        "created_at": b.created_at.isoformat() if b.created_at else None,
    }


def _capture_booking_payment(
    booking: Booking,
    payment: Payment,
    payment_id: str,
    signature: str,
    db: Session,
) -> None:
    if payment.status == "captured" and booking.status in ("paid", "in_progress", "completed"):
        return
    payment.razorpay_payment_id = payment_id
    payment.razorpay_signature = signature
    payment.status = "captured"
    booking.status = "paid"

    existing_escrow = db.query(Escrow).filter(Escrow.booking_id == booking.id).first()
    if not existing_escrow:
        db.add(
            Escrow(
                booking_id=booking.id,
                payment_id=payment.id,
                total_amount_inr=booking.total_amount_inr,
                platform_fee_inr=booking.platform_fee_inr,
                companion_amount_inr=booking.companion_payout_inr,
                status="held",
            )
        )


@router.post("/bookings")
def create_booking(
    payload: BookingCreate,
    user: User = Depends(require_verified_user),
    db: Session = Depends(get_db),
):
    if not payload.conduct_accepted:
        raise HTTPException(status_code=400, detail="You must accept the 18+ platonic Code of Conduct.")

    place_ok, reason = validate_public_meeting_place(payload.meeting_place)
    if not place_ok:
        raise HTTPException(status_code=400, detail=reason)

    comp = db.query(CompanionProfile).filter(CompanionProfile.id == payload.companion_id).first()
    if not comp or not comp.is_active:
        raise HTTPException(status_code=404, detail="Companion not available.")
    comp_user = db.query(User).filter(User.id == comp.user_id).first()
    if not comp_user or not comp_user.id_verified:
        raise HTTPException(status_code=400, detail="Companion is not yet ID verified.")
    if comp_user.is_suspended or comp_user.is_banned or comp_user.is_deleted:
        raise HTTPException(status_code=400, detail="Companion account is currently unavailable.")
    if comp.user_id == user.id:
        raise HTTPException(status_code=400, detail="You cannot book yourself.")

    # Check user blocks in either direction
    blocked = (
        db.query(UserBlock)
        .filter(
            ((UserBlock.blocker_id == user.id) & (UserBlock.blocked_id == comp.user_id))
            | ((UserBlock.blocker_id == comp.user_id) & (UserBlock.blocked_id == user.id))
        )
        .first()
    )
    if blocked:
        raise HTTPException(status_code=403, detail="Cannot book because one user has blocked the other.")

    # Prevent double booking overlaps for the companion on the same date
    req_start = _time_to_minutes(payload.start_time)
    req_end = req_start + payload.hours * 60
    active_same_day = (
        db.query(Booking)
        .filter(
            Booking.companion_id == comp.id,
            Booking.booking_date == payload.booking_date,
            Booking.status.in_(["requested", "accepted", "paid", "in_progress"]),
        )
        .all()
    )
    for existing in active_same_day:
        ex_start = _time_to_minutes(existing.start_time)
        ex_end = ex_start + existing.hours * 60
        if req_start < ex_end and ex_start < req_end:
            raise HTTPException(
                status_code=409,
                detail="Companion already has an overlapping booking for that date and time window.",
            )

    total = comp.hourly_rate_inr * payload.hours
    platform_fee = round(total * settings.PLATFORM_FEE_RATE)
    companion_payout = total - platform_fee

    booking = Booking(
        client_id=user.id,
        companion_id=comp.id,
        booking_date=payload.booking_date,
        start_time=payload.start_time,
        hours=payload.hours,
        occasion=payload.occasion,
        meeting_place=payload.meeting_place.strip(),
        conduct_accepted=True,
        total_amount_inr=total,
        platform_fee_inr=platform_fee,
        companion_payout_inr=companion_payout,
        status="requested",
    )
    db.add(booking)
    db.flush()

    _notify(
        db,
        comp.user_id,
        f"New booking request from {user.full_name}",
        f"{payload.occasion} on {payload.booking_date} at {payload.start_time} ({payload.meeting_place}).",
        "/dashboard/companion",
    )
    db.commit()
    db.refresh(booking)
    return serialize_booking(booking, db)


@router.get("/bookings/my")
def my_bookings(user: User = Depends(require_active_user), db: Session = Depends(get_db)):
    if user.role == "companion":
        comp = db.query(CompanionProfile).filter(CompanionProfile.user_id == user.id).first()
        if not comp:
            return []
        rows = db.query(Booking).filter(Booking.companion_id == comp.id).order_by(Booking.id.desc()).all()
    else:
        rows = db.query(Booking).filter(Booking.client_id == user.id).order_by(Booking.id.desc()).all()
    return [serialize_booking(b, db) for b in rows]


@router.post("/bookings/{booking_id}/accept")
def accept_booking(
    booking_id: int,
    user: User = Depends(require_verified_user),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")
    comp = db.query(CompanionProfile).filter(CompanionProfile.id == booking.companion_id).first()
    if not comp or comp.user_id != user.id:
        raise HTTPException(status_code=403, detail="Only the booked companion can accept.")
    if booking.status != "requested":
        raise HTTPException(status_code=400, detail="Booking is not in requested state.")
    booking.status = "accepted"
    _notify(
        db,
        booking.client_id,
        f"{comp.display_name} accepted your booking",
        f"Complete Razorpay escrow payment for {booking.occasion} on {booking.booking_date}.",
        "/dashboard/client",
    )
    db.commit()
    return {"message": "Booking accepted! Client can now fund escrow.", "booking": serialize_booking(booking, db)}


@router.post("/bookings/{booking_id}/decline")
def decline_booking(
    booking_id: int,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")
    comp = db.query(CompanionProfile).filter(CompanionProfile.id == booking.companion_id).first()
    if not comp or comp.user_id != user.id:
        raise HTTPException(status_code=403, detail="Only the booked companion can decline.")
    if booking.status not in ("requested", "accepted"):
        raise HTTPException(status_code=400, detail="Cannot decline a paid or active booking.")
    booking.status = "declined"
    _notify(
        db,
        booking.client_id,
        f"Booking #{booking.id} declined",
        f"{comp.display_name} could not make this slot.",
        "/browse",
    )
    db.commit()
    return {"message": "Booking declined."}


@router.post("/bookings/{booking_id}/cancel")
def cancel_booking(
    booking_id: int,
    payload: BookingCancelRequest = BookingCancelRequest(),
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")
    comp = db.query(CompanionProfile).filter(CompanionProfile.id == booking.companion_id).first()
    if user.id not in (booking.client_id, comp.user_id if comp else -1):
        raise HTTPException(status_code=403, detail="Unauthorized to cancel this booking.")
    if booking.status not in ("requested", "accepted", "paid"):
        raise HTTPException(status_code=400, detail="Only requested, accepted, or pre-start paid bookings can be cancelled.")

    refunded = False
    if booking.status == "paid":
        escrow = db.query(Escrow).filter(Escrow.booking_id == booking.id).first()
        payment = db.query(Payment).filter(Payment.booking_id == booking.id, Payment.status == "captured").first()
        if payment and payment.mode == "razorpay":
            issue_razorpay_refund(payment.razorpay_payment_id, payment.amount_inr, booking.id)
        if escrow and escrow.status == "held":
            escrow.status = "refunded"
            refunded = True
        if payment:
            payment.status = "refunded"
        booking.status = "refunded"
    else:
        booking.status = "cancelled"

    other_uid = comp.user_id if (comp and user.id == booking.client_id) else booking.client_id
    if other_uid:
        _notify(
            db,
            other_uid,
            f"Booking #{booking.id} cancelled",
            f"Cancelled ({payload.reason}). {'Escrow refunded.' if refunded else ''}",
            "/dashboard/companion" if other_uid == (comp.user_id if comp else -1) else "/dashboard/client",
        )
    db.commit()
    return {
        "message": "Booking cancelled and escrow refunded." if refunded else "Booking cancelled.",
        "booking": serialize_booking(booking, db),
    }


@router.post("/payments/create-order")
def create_razorpay_order(
    payload: CreateOrderRequest,
    user: User = Depends(require_verified_user),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(Booking.id == payload.booking_id).first()
    if not booking or booking.client_id != user.id:
        raise HTTPException(status_code=404, detail="Booking not found.")
    if booking.status != "accepted":
        raise HTTPException(status_code=400, detail="Booking must be accepted before escrow payment.")

    # Reuse existing uncaptured order matching the active gateway mode to prevent duplicate payment orders
    has_live_keys = bool(settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET)
    expected_mode = "razorpay" if has_live_keys else "test_sandbox"
    existing_payment = (
        db.query(Payment)
        .filter(
            Payment.booking_id == booking.id,
            Payment.status == "created",
            Payment.mode == expected_mode,
        )
        .order_by(Payment.id.desc())
        .first()
    )
    if existing_payment:
        out = {
            "order_id": existing_payment.razorpay_order_id,
            "razorpay_order_id": existing_payment.razorpay_order_id,
            "amount": existing_payment.amount_inr * 100,
            "amount_paise": existing_payment.amount_inr * 100,
            "amount_inr": existing_payment.amount_inr,
            "currency": "INR",
            "key_id": settings.RAZORPAY_KEY_ID or "rzp_test_sandbox",
            "mode": existing_payment.mode,
        }
        if settings.ENVIRONMENT != "production" and existing_payment.mode == "test_sandbox":
            out["test_signature"] = "test_mode_sig"
        return out

    amount_paise = booking.total_amount_inr * 100
    if amount_paise < 100:
        raise HTTPException(status_code=400, detail="Minimum Razorpay order amount is 100 paise (₹1).")

    order_id = f"order_test_{booking.id}_{secrets.token_hex(4)}"
    mode = "test_sandbox"

    if has_live_keys:
        try:
            rzp_client = razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))
            rzp_order = rzp_client.order.create(
                {
                    "amount": amount_paise,
                    "currency": "INR",
                    "receipt": f"meetzy_bk_{booking.id}",
                    "notes": {"booking_id": str(booking.id), "platform_fee": str(booking.platform_fee_inr)},
                }
            )
            order_id = rzp_order["id"]
            mode = "razorpay"
        except razorpay.errors.BadRequestError as exc:
            err_msg = str(exc)
            if "auth" in err_msg.lower() or "key" in err_msg.lower() or "unauthorized" in err_msg.lower():
                raise HTTPException(status_code=401, detail="Razorpay authentication failed.") from exc
            raise HTTPException(status_code=500, detail=f"Razorpay order creation failed: {err_msg}") from exc
        except Exception as exc:
            err_msg = str(exc)
            if "401" in err_msg or "auth" in err_msg.lower() or "unauthorized" in err_msg.lower():
                raise HTTPException(status_code=401, detail="Razorpay authentication failed.") from exc
            raise HTTPException(status_code=500, detail="Unable to initialize Razorpay order.") from exc
    elif settings.ENVIRONMENT == "production":
        raise HTTPException(status_code=503, detail="Payment gateway keys are not configured.")

    payment = Payment(
        booking_id=booking.id,
        razorpay_order_id=order_id,
        amount_inr=booking.total_amount_inr,
        mode=mode,
        status="created",
    )
    db.add(payment)
    db.commit()

    out = {
        "order_id": order_id,
        "razorpay_order_id": order_id,
        "amount": amount_paise,
        "amount_paise": amount_paise,
        "amount_inr": booking.total_amount_inr,
        "currency": "INR",
        "key_id": settings.RAZORPAY_KEY_ID or "rzp_test_sandbox",
        "mode": mode,
    }
    if settings.ENVIRONMENT != "production" and mode == "test_sandbox":
        out["test_signature"] = "test_mode_sig"
    return out


@router.post("/payments/verify")
def verify_razorpay_payment(
    payload: VerifyPaymentRequest,
    user: User = Depends(require_verified_user),
    db: Session = Depends(get_db),
):
    if not (
        payload.razorpay_order_id.strip()
        and payload.razorpay_payment_id.strip()
        and payload.razorpay_signature.strip()
    ):
        raise HTTPException(status_code=400, detail="Missing required Razorpay verification fields.")

    booking = db.query(Booking).filter(Booking.id == payload.booking_id).first()
    if not booking or booking.client_id != user.id:
        raise HTTPException(status_code=404, detail="Booking not found.")

    payment = db.query(Payment).filter(Payment.razorpay_order_id == payload.razorpay_order_id).first()
    if not payment or payment.booking_id != booking.id:
        raise HTTPException(status_code=404, detail="Payment order not found.")
    if payment.status == "captured":
        return {"message": "Payment already verified and held in escrow.", "booking": serialize_booking(booking, db)}

    if not verify_razorpay_signature(
        payload.razorpay_order_id, payload.razorpay_payment_id, payload.razorpay_signature
    ):
        raise HTTPException(status_code=400, detail="Invalid Razorpay payment signature.")

    _capture_booking_payment(booking, payment, payload.razorpay_payment_id, payload.razorpay_signature, db)
    comp = db.query(CompanionProfile).filter(CompanionProfile.id == booking.companion_id).first()
    if comp:
        _notify(
            db,
            comp.user_id,
            f"Escrow funded for Booking #{booking.id}",
            f"₹{booking.total_amount_inr} is held safely in escrow.",
            "/dashboard/companion",
        )
    db.commit()
    return {
        "message": f"₹{booking.total_amount_inr} captured in Razorpay Escrow. Companion receives ₹{booking.companion_payout_inr} (85%) upon completion.",
        "booking": serialize_booking(booking, db),
    }


@router.post("/payments/webhook")
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: str = Header(default=""),
    db: Session = Depends(get_db),
):
    body_bytes = await request.body()
    if not verify_razorpay_webhook_signature(body_bytes, x_razorpay_signature):
        raise HTTPException(status_code=400, detail="Invalid Razorpay webhook signature.")

    event = json.loads(body_bytes.decode("utf-8"))
    evt_type = event.get("event")
    entity = event.get("payload", {}).get("payment", {}).get("entity", {})
    order_id = entity.get("order_id")
    payment_id = entity.get("id")

    if evt_type == "payment.captured" and order_id:
        payment = db.query(Payment).filter(Payment.razorpay_order_id == order_id).first()
        if payment:
            booking = db.query(Booking).filter(Booking.id == payment.booking_id).first()
            if booking:
                _capture_booking_payment(booking, payment, payment_id or "wh_captured", x_razorpay_signature, db)
                db.commit()
    elif evt_type == "refund.processed" and order_id:
        payment = db.query(Payment).filter(Payment.razorpay_order_id == order_id).first()
        if payment:
            payment.status = "refunded"
            escrow = db.query(Escrow).filter(Escrow.payment_id == payment.id).first()
            if escrow:
                escrow.status = "refunded"
            booking = db.query(Booking).filter(Booking.id == payment.booking_id).first()
            if booking:
                booking.status = "refunded"
            db.commit()

    return {"status": "ok"}


@router.post("/bookings/{booking_id}/start")
def start_booking(
    booking_id: int,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")
    comp = db.query(CompanionProfile).filter(CompanionProfile.id == booking.companion_id).first()
    if user.id not in (booking.client_id, comp.user_id if comp else -1):
        raise HTTPException(status_code=403, detail="Unauthorized.")
    if booking.status != "paid":
        raise HTTPException(status_code=400, detail="Escrow payment must be captured before starting.")
    booking.status = "in_progress"
    booking.started_at = datetime.now(timezone.utc)
    db.commit()
    return {"message": "Meetup started! 15-minute safety check-in timer activated.", "booking": serialize_booking(booking, db)}


@router.post("/bookings/{booking_id}/complete")
def complete_booking(
    booking_id: int,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")
    comp = db.query(CompanionProfile).filter(CompanionProfile.id == booking.companion_id).first()
    if user.id not in (booking.client_id, comp.user_id if comp else -1):
        raise HTTPException(status_code=403, detail="Unauthorized.")
    if booking.status not in ("in_progress", "paid"):
        raise HTTPException(status_code=400, detail="Booking cannot be completed in its current state.")

    open_dispute = db.query(Dispute).filter(Dispute.booking_id == booking.id, Dispute.status == "open").first()
    escrow = db.query(Escrow).filter(Escrow.booking_id == booking.id).first()

    booking.status = "completed"
    booking.completed_at = datetime.now(timezone.utc)
    if escrow and not open_dispute:
        escrow.payout_reference = dispatch_companion_payout(
            booking_id=booking.id,
            amount_inr=escrow.companion_amount_inr,
            upi_id=comp.upi_id if comp else None,
            fund_account_id=comp.razorpay_fund_account_id if comp else None,
        )
        escrow.status = "released"
        escrow.released_at = datetime.now(timezone.utc)
        if comp:
            _notify(
                db,
                comp.user_id,
                f"₹{booking.companion_payout_inr} payout released",
                f"Escrow released for Booking #{booking.id}.",
                "/dashboard/companion",
            )

    db.commit()
    return {
        "message": (
            "Meeting marked complete! Escrow held due to open dispute."
            if open_dispute
            else f"Meeting complete! ₹{booking.companion_payout_inr} (85%) released from escrow to companion."
        ),
        "booking": serialize_booking(booking, db),
    }


@router.post("/bookings/{booking_id}/end-early")
def companion_end_early_no_penalty(
    booking_id: int,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")
    comp = db.query(CompanionProfile).filter(CompanionProfile.id == booking.companion_id).first()
    if not comp or comp.user_id != user.id:
        raise HTTPException(status_code=403, detail="Only the companion can trigger a no-penalty early exit.")

    booking.status = "ended_early"
    booking.completed_at = datetime.now(timezone.utc)
    escrow = db.query(Escrow).filter(Escrow.booking_id == booking.id).first()
    if escrow and escrow.status == "held":
        escrow.payout_reference = dispatch_companion_payout(
            booking_id=booking.id,
            amount_inr=escrow.companion_amount_inr,
            upi_id=comp.upi_id,
            fund_account_id=comp.razorpay_fund_account_id,
        )
        escrow.status = "released"
        escrow.released_at = datetime.now(timezone.utc)

    db.add(
        Report(
            reporter_id=user.id,
            reported_user_id=booking.client_id,
            booking_id=booking.id,
            category="companion_early_exit",
            details=f"Companion {comp.display_name} exercised zero-penalty early exit during booking #{booking.id}.",
            status="open",
        )
    )
    db.commit()
    return {
        "message": "Booking ended safely with zero penalty to companion. Trust & Safety notified.",
        "booking": serialize_booking(booking, db),
    }


@router.post("/reviews")
def create_review(
    payload: ReviewCreate,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(Booking.id == payload.booking_id).first()
    if not booking or booking.status not in ("completed", "ended_early"):
        raise HTTPException(status_code=400, detail="Reviews can only be submitted after a meeting completes.")
    comp = db.query(CompanionProfile).filter(CompanionProfile.id == booking.companion_id).first()
    if user.id == booking.client_id:
        reviewee_id = comp.user_id
    elif comp and user.id == comp.user_id:
        reviewee_id = booking.client_id
    else:
        raise HTTPException(status_code=403, detail="Unauthorized to review this booking.")

    existing = (
        db.query(Review)
        .filter(Review.booking_id == booking.id, Review.reviewer_id == user.id)
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="You already rated this booking.")

    rev = Review(
        booking_id=booking.id,
        reviewer_id=user.id,
        reviewee_id=reviewee_id,
        rating=payload.rating,
        comment=payload.comment.strip(),
    )
    db.add(rev)
    db.flush()

    target_user = db.query(User).filter(User.id == reviewee_id).first()
    if target_user:
        all_revs = db.query(Review).filter(Review.reviewee_id == reviewee_id).all()
        target_user.rating_count = len(all_revs)
        target_user.rating_avg = round(sum(r.rating for r in all_revs) / len(all_revs), 2)
        if target_user.role == "companion" and comp:
            comp.rating_avg = target_user.rating_avg
            comp.review_count = target_user.rating_count

    db.commit()
    return {"message": "Review recorded.", "rating": rev.rating}
