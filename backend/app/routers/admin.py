import re
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from ..config import settings
from ..database import get_db
from ..deps import require_admin
from ..models import (
    Appeal,
    AuditLog,
    Availability,
    Booking,
    CompanionProfile,
    Dispute,
    EmergencyContact,
    Escrow,
    IDVerification,
    Notification,
    Payment,
    Report,
    Review,
    User,
    UserBlock,
)
from ..schemas import (
    AdminAppealDecision,
    AdminCompanionCreate,
    AdminCompanionStatusUpdate,
    AdminDisputeResolve,
    AdminMemberAction,
    AdminReportAction,
    AdminVerifyDecision,
)
from ..security import dispatch_companion_payout, hash_password, issue_razorpay_refund

EMAIL_RX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

router = APIRouter(prefix="/api/admin", tags=["admin"])

MIME_MAP = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
}


def _log_audit(db: Session, admin_id: int, action: str, target_type: str, target_id: int, details: str):
    db.add(
        AuditLog(
            actor_id=admin_id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            details=details,
        )
    )


def _serialize_admin_companion(cp: CompanionProfile, db: Session) -> Optional[dict]:
    u = db.query(User).filter(User.id == cp.user_id).first()
    if not u or u.is_deleted:
        return None
    booking_count = db.query(Booking).filter(Booking.companion_id == cp.id).count()
    slot_count = db.query(Availability).filter(Availability.companion_id == cp.id, Availability.is_booked.is_(False)).count()
    return {
        "id": cp.id,
        "user_id": u.id,
        "display_name": cp.display_name,
        "full_name": u.full_name,
        "email": u.email,
        "phone": u.phone,
        "city": cp.city,
        "area": cp.area,
        "age": cp.age,
        "hourly_rate_inr": cp.hourly_rate_inr,
        "bio": cp.bio,
        "occasions": cp.occasions or [],
        "languages": cp.languages or [],
        "interests": cp.interests or [],
        "is_active": cp.is_active,
        "id_verified": u.id_verified,
        "id_verification_status": u.id_verification_status,
        "is_suspended": u.is_suspended,
        "is_banned": u.is_banned,
        "booking_count": booking_count,
        "open_slots": slot_count,
        "live_on_browse": bool(cp.is_active and u.id_verified and not u.is_suspended and not u.is_banned),
    }


@router.get("/overview")
def admin_overview(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    bookings = db.query(Booking).all()
    escrows = db.query(Escrow).all()
    verifications = db.query(IDVerification).order_by(IDVerification.id.desc()).all()
    reports = db.query(Report).order_by(Report.id.desc()).all()
    disputes = db.query(Dispute).order_by(Dispute.id.desc()).all()
    appeals = db.query(Appeal).order_by(Appeal.id.desc()).all()
    users = db.query(User).filter(User.is_deleted.is_(False)).order_by(User.id.desc()).all()

    total_gmv = sum(e.total_amount_inr for e in escrows)
    platform_rev = sum(e.platform_fee_inr for e in escrows if e.status == "released")
    comp_payouts = sum(e.companion_amount_inr for e in escrows if e.status == "released")
    escrow_held = sum(e.total_amount_inr for e in escrows if e.status in ("held", "frozen_dispute"))

    ver_list = []
    for v in verifications:
        u = db.query(User).filter(User.id == v.user_id).first()
        ver_list.append(
            {
                "id": v.id,
                "user_id": v.user_id,
                "user_name": u.full_name if u else "Unknown",
                "user_role": u.role if u else "client",
                "document_type": v.document_type,
                "document_ref": v.document_ref,
                "has_id_file": bool(v.id_image_url),
                "has_selfie_file": bool(v.selfie_image_url),
                "status": v.status,
            }
        )

    rep_list = []
    for r in reports:
        target = db.query(User).filter(User.id == r.reported_user_id).first()
        rep_list.append(
            {
                "id": r.id,
                "reported_user_id": r.reported_user_id,
                "reported_user_name": target.full_name if target else "User",
                "booking_id": r.booking_id,
                "category": r.category,
                "details": r.details,
                "status": r.status,
            }
        )

    disp_list = []
    for d in disputes:
        esc = db.query(Escrow).filter(Escrow.booking_id == d.booking_id).first()
        disp_list.append(
            {
                "id": d.id,
                "booking_id": d.booking_id,
                "reason": d.reason,
                "status": d.status,
                "amount_inr": esc.total_amount_inr if esc else 0,
            }
        )

    appeal_list = []
    for ap in appeals:
        u = db.query(User).filter(User.id == ap.user_id).first()
        appeal_list.append(
            {
                "id": ap.id,
                "user_id": ap.user_id,
                "user_name": u.full_name if u else "User",
                "reason": ap.reason,
                "status": ap.status,
            }
        )

    payout_list = []
    for e in escrows:
        b = db.query(Booking).filter(Booking.id == e.booking_id).first()
        cp = db.query(CompanionProfile).filter(CompanionProfile.id == b.companion_id).first() if b else None
        payout_list.append(
            {
                "id": e.id,
                "booking_id": e.booking_id,
                "companion_name": cp.display_name if cp else "Companion",
                "companion_amount_inr": e.companion_amount_inr,
                "platform_fee_inr": e.platform_fee_inr,
                "payout_reference": e.payout_reference,
                "status": e.status,
            }
        )

    member_list = [
        {
            "id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "phone": u.phone,
            "role": u.role,
            "phone_verified": u.phone_verified,
            "id_verified": u.id_verified,
            "id_verification_status": u.id_verification_status,
            "rating_avg": u.rating_avg,
            "offense_count": u.offense_count,
            "is_suspended": u.is_suspended,
            "is_banned": u.is_banned,
        }
        for u in users
    ]

    companion_rows = db.query(CompanionProfile).order_by(CompanionProfile.id.desc()).all()
    companion_list = [
        item for cp in companion_rows if (item := _serialize_admin_companion(cp, db)) is not None
    ]

    return {
        "analytics": {
            "total_gmv_inr": total_gmv,
            "platform_revenue_inr": platform_rev,
            "companion_payouts_inr": comp_payouts,
            "escrow_held_inr": escrow_held,
            "total_bookings": len(bookings),
            "total_members": len(users),
            "total_companions": len(companion_list),
            "pending_verifications": sum(1 for v in verifications if v.status == "pending"),
            "open_reports": sum(1 for r in reports if r.status == "open"),
            "open_disputes": sum(1 for d in disputes if d.status == "open"),
            "open_appeals": sum(1 for ap in appeals if ap.status == "open"),
        },
        "verifications": ver_list,
        "reports": rep_list,
        "disputes": disp_list,
        "appeals": appeal_list,
        "payouts": payout_list,
        "members": member_list,
        "companions": companion_list,
    }


@router.get("/verifications/{verification_id}/file/{kind}")
def get_verification_file(
    verification_id: int,
    kind: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ver = db.query(IDVerification).filter(IDVerification.id == verification_id).first()
    if not ver:
        raise HTTPException(status_code=404, detail="Verification record not found.")
    fname = ver.id_image_url if kind == "id" else ver.selfie_image_url if kind == "selfie" else None
    if not fname:
        raise HTTPException(status_code=404, detail="Uploaded file not found.")
    safe_name = Path(fname).name
    target_path = Path(settings.PRIVATE_UPLOAD_DIR) / safe_name
    if not target_path.exists():
        raise HTTPException(status_code=404, detail="File missing on storage.")
    media_type = MIME_MAP.get(target_path.suffix.lower(), "application/octet-stream")
    return FileResponse(
        path=target_path,
        media_type=media_type,
        headers={"Content-Disposition": f'inline; filename="{safe_name}"', "X-Content-Type-Options": "nosniff"},
    )


@router.get("/members")
def list_members(
    q: Optional[str] = None,
    role: Optional[str] = None,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    users = db.query(User).filter(User.is_deleted.is_(False)).order_by(User.id.desc()).all()
    out = []
    for u in users:
        if role and role != "all" and u.role != role:
            continue
        if q:
            needle = q.strip().lower()
            if needle not in f"{u.full_name} {u.email} {u.phone}".lower():
                continue
        out.append(
            {
                "id": u.id,
                "full_name": u.full_name,
                "email": u.email,
                "phone": u.phone,
                "role": u.role,
                "phone_verified": u.phone_verified,
                "id_verified": u.id_verified,
                "id_verification_status": u.id_verification_status,
                "rating_avg": u.rating_avg,
                "offense_count": u.offense_count,
                "is_suspended": u.is_suspended,
                "is_banned": u.is_banned,
            }
        )
    return out


@router.post("/members/{user_id}/action")
def member_maintenance_action(
    user_id: int,
    payload: AdminMemberAction,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="Member not found.")
    if target.id == admin.id and payload.action in ("suspend", "ban"):
        raise HTTPException(status_code=400, detail="Admin cannot suspend or ban themselves.")

    act = payload.action
    if act == "verify_id":
        target.id_verified = True
        target.id_verification_status = "approved"
    elif act == "reject_id":
        target.id_verified = False
        target.id_verification_status = "rejected"
    elif act == "suspend":
        target.is_suspended = True
    elif act == "unsuspend":
        target.is_suspended = False
    elif act == "ban":
        target.is_banned = True
        target.is_suspended = True
    elif act == "unban":
        target.is_banned = False
        target.is_suspended = False
    else:
        raise HTTPException(status_code=400, detail="Invalid member maintenance action.")

    _log_audit(db, admin.id, f"member:{act}", "user", target.id, payload.notes or f"{act} by {admin.email}")
    db.commit()
    return {"message": f"Member {target.full_name} updated ({act})."}


@router.post("/verifications/{verification_id}")
def decide_verification(
    verification_id: int,
    payload: AdminVerifyDecision,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ver = db.query(IDVerification).filter(IDVerification.id == verification_id).first()
    if not ver:
        raise HTTPException(status_code=404, detail="Verification record not found.")
    if payload.status not in ("approved", "rejected"):
        raise HTTPException(status_code=400, detail="Status must be approved or rejected.")

    ver.status = payload.status
    ver.admin_notes = payload.notes
    ver.reviewed_by = admin.id
    ver.reviewed_at = datetime.now(timezone.utc)

    u = db.query(User).filter(User.id == ver.user_id).first()
    if u:
        u.id_verification_status = payload.status
        u.id_verified = payload.status == "approved"
        db.add(
            Notification(
                user_id=u.id,
                title=f"18+ ID Verification {payload.status}",
                body="You can now request and accept Meetzy bookings." if u.id_verified else "Please resubmit a clearer ID document.",
                link="/auth",
            )
        )

    _log_audit(db, admin.id, f"verification:{payload.status}", "id_verification", ver.id, payload.notes)
    db.commit()
    return {"message": f"User verification {payload.status}."}


@router.post("/reports/{report_id}")
def handle_report(
    report_id: int,
    payload: AdminReportAction,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rep = db.query(Report).filter(Report.id == report_id).first()
    if not rep:
        raise HTTPException(status_code=404, detail="Report not found.")
    target = db.query(User).filter(User.id == rep.reported_user_id).first()

    if payload.action == "ban":
        rep.status = "banned"
        if target:
            target.is_banned = True
            target.is_suspended = True
        msg = "User permanently banned."
    elif payload.action == "unsuspend_dismiss":
        rep.status = "dismissed"
        if target:
            target.is_suspended = False
        msg = "Report dismissed and suspension lifted."
    else:
        raise HTTPException(status_code=400, detail="Invalid report action.")

    _log_audit(db, admin.id, f"report:{payload.action}", "report", rep.id, msg)
    db.commit()
    return {"message": msg}


@router.post("/appeals/{appeal_id}")
def decide_appeal(
    appeal_id: int,
    payload: AdminAppealDecision,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    ap = db.query(Appeal).filter(Appeal.id == appeal_id).first()
    if not ap:
        raise HTTPException(status_code=404, detail="Appeal not found.")
    if payload.decision not in ("approved", "rejected"):
        raise HTTPException(status_code=400, detail="Decision must be approved or rejected.")

    ap.status = payload.decision
    ap.admin_notes = payload.notes
    ap.reviewed_at = datetime.now(timezone.utc)
    u = db.query(User).filter(User.id == ap.user_id).first()
    if u:
        if payload.decision == "approved":
            u.is_suspended = False
        db.add(
            Notification(
                user_id=u.id,
                title=f"Suspension Appeal {payload.decision}",
                body=payload.notes or ("Suspension lifted." if payload.decision == "approved" else "Suspension upheld."),
                link="/auth",
            )
        )
    _log_audit(db, admin.id, f"appeal:{payload.decision}", "appeal", ap.id, payload.notes)
    db.commit()
    return {"message": f"Appeal {payload.decision}."}


@router.post("/disputes/{dispute_id}")
def resolve_dispute(
    dispute_id: int,
    payload: AdminDisputeResolve,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    disp = db.query(Dispute).filter(Dispute.id == dispute_id).first()
    if not disp:
        raise HTTPException(status_code=404, detail="Dispute not found.")

    booking = db.query(Booking).filter(Booking.id == disp.booking_id).first()
    escrow = db.query(Escrow).filter(Escrow.booking_id == disp.booking_id).first()

    if payload.resolution == "refund_client":
        payment = db.query(Payment).filter(Payment.booking_id == disp.booking_id, Payment.status == "captured").first()
        if payment and payment.mode == "razorpay":
            issue_razorpay_refund(payment.razorpay_payment_id, payment.amount_inr, disp.booking_id)
        if payment:
            payment.status = "refunded"
        disp.status = "resolved_refund"
        if booking:
            booking.status = "refunded"
        if escrow:
            escrow.status = "refunded"
        msg = "Dispute resolved: Full refund issued to client."
    elif payload.resolution == "release_companion":
        disp.status = "resolved_release"
        if booking:
            booking.status = "completed"
        if escrow:
            comp = db.query(CompanionProfile).filter(CompanionProfile.id == booking.companion_id).first() if booking else None
            escrow.payout_reference = dispatch_companion_payout(
                booking_id=disp.booking_id,
                amount_inr=escrow.companion_amount_inr,
                upi_id=comp.upi_id if comp else None,
                fund_account_id=comp.razorpay_fund_account_id if comp else None,
            )
            escrow.status = "released"
            escrow.released_at = datetime.now(timezone.utc)
        msg = "Dispute resolved: 85% escrow released to companion."
    else:
        raise HTTPException(status_code=400, detail="Invalid resolution.")

    disp.resolution_notes = payload.notes
    disp.resolved_at = datetime.now(timezone.utc)
    _log_audit(db, admin.id, f"dispute:{payload.resolution}", "dispute", disp.id, msg)
    db.commit()
    return {"message": msg}


@router.get("/companions")
def list_admin_companions(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(CompanionProfile).order_by(CompanionProfile.id.desc()).all()
    return [item for cp in rows if (item := _serialize_admin_companion(cp, db)) is not None]


@router.post("/companions")
def create_companion_as_admin(
    payload: AdminCompanionCreate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    clean_email = payload.email.lower().strip()
    clean_phone = payload.phone.strip()
    if not EMAIL_RX.match(clean_email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    existing = (
        db.query(User)
        .filter((User.email == clean_email) | (User.phone == clean_phone))
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="Email or phone number is already registered.")

    now = datetime.now(timezone.utc)
    clean_full_name = payload.full_name.strip()
    parts = clean_full_name.split()
    default_display = f"{parts[0]} {parts[-1][0]}." if len(parts) > 1 else clean_full_name
    clean_display = (payload.display_name or "").strip() or default_display

    ver_status = "approved" if payload.auto_verify_id else "unsubmitted"
    user = User(
        full_name=clean_full_name,
        email=clean_email,
        phone=clean_phone,
        password_hash=hash_password(payload.password),
        role="companion",
        age=payload.age,
        area=payload.area.strip() or "Dalpat Sagar",
        bio=payload.bio.strip(),
        interests=payload.interests or ["Chai", "City walks"],
        is_18_plus=True,
        email_verified=payload.auto_verify_id,
        phone_verified=payload.auto_verify_id,
        id_verified=payload.auto_verify_id,
        id_verification_status=ver_status,
        terms_accepted_at=now,
        privacy_accepted_at=now,
    )
    db.add(user)
    db.flush()

    cp = CompanionProfile(
        user_id=user.id,
        display_name=clean_display,
        city="Jagdalpur",
        area=user.area,
        age=payload.age,
        hourly_rate_inr=payload.hourly_rate_inr,
        bio=payload.bio.strip(),
        occasions=payload.occasions or ["Coffee & chat", "City walk"],
        languages=payload.languages or ["Hindi", "English"],
        interests=payload.interests or ["Chai", "City walks"],
        avatar_color=payload.avatar_color or "plum",
        is_active=True,
    )
    db.add(cp)
    db.flush()

    if payload.add_starter_slot:
        tomorrow = (datetime.now(timezone.utc) + timedelta(days=1)).date().isoformat()
        db.add(
            Availability(
                companion_id=cp.id,
                date=tomorrow,
                start_time="15:00",
                end_time="19:00",
                is_booked=False,
            )
        )

    _log_audit(db, admin.id, "companion:create", "companion_profile", cp.id, f"Added {clean_display} ({clean_email})")
    db.commit()
    db.refresh(cp)
    return {
        "message": f"Companion {clean_display} added to Meetzy Jagdalpur.",
        "companion": _serialize_admin_companion(cp, db),
    }


@router.patch("/companions/{companion_id}/status")
def toggle_companion_status(
    companion_id: int,
    payload: AdminCompanionStatusUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cp = db.query(CompanionProfile).filter(CompanionProfile.id == companion_id).first()
    if not cp:
        raise HTTPException(status_code=404, detail="Companion profile not found.")
    u = db.query(User).filter(User.id == cp.user_id).first()
    if not u or u.is_deleted:
        raise HTTPException(status_code=404, detail="Companion account was already removed.")

    cp.is_active = bool(payload.is_active)
    state_label = "published" if cp.is_active else "hidden"
    _log_audit(db, admin.id, f"companion:{state_label}", "companion_profile", cp.id, f"Set is_active={cp.is_active}")
    db.commit()
    return {
        "message": f"{cp.display_name} is now {state_label} on Browse.",
        "companion": _serialize_admin_companion(cp, db),
    }


@router.delete("/companions/{companion_id}")
def remove_companion_as_admin(
    companion_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cp = db.query(CompanionProfile).filter(CompanionProfile.id == companion_id).first()
    if not cp:
        raise HTTPException(status_code=404, detail="Companion profile not found.")
    u = db.query(User).filter(User.id == cp.user_id).first()
    if not u or u.is_deleted:
        raise HTTPException(status_code=404, detail="Companion already removed.")

    bookings = db.query(Booking).filter(Booking.companion_id == cp.id).all()
    for bk in bookings:
        esc = db.query(Escrow).filter(Escrow.booking_id == bk.id).first()
        if esc and esc.status in ("held", "frozen_dispute"):
            raise HTTPException(
                status_code=409,
                detail="Cannot remove companion while an active escrow hold or dispute is open.",
            )

    has_history = bool(
        bookings
        or db.query(Report).filter((Report.reported_user_id == u.id) | (Report.reporter_id == u.id)).first()
        or db.query(Review).filter((Review.reviewee_id == u.id) | (Review.reviewer_id == u.id)).first()
        or db.query(Dispute).filter(Dispute.opened_by_id == u.id).first()
    )

    label = cp.display_name
    if not has_history:
        db.query(Availability).filter(Availability.companion_id == cp.id).delete()
        db.query(IDVerification).filter(IDVerification.user_id == u.id).delete()
        db.query(EmergencyContact).filter(EmergencyContact.user_id == u.id).delete()
        db.query(Notification).filter(Notification.user_id == u.id).delete()
        db.query(Appeal).filter(Appeal.user_id == u.id).delete()
        db.query(UserBlock).filter((UserBlock.blocker_id == u.id) | (UserBlock.blocked_id == u.id)).delete()
        db.delete(cp)
        db.delete(u)
        _log_audit(db, admin.id, "companion:delete", "companion_profile", companion_id, f"Permanently deleted {label}")
        db.commit()
        return {"message": f"Companion {label} permanently removed."}

    cp.is_active = False
    cp.display_name = "Removed Companion"
    cp.upi_id = None
    cp.bank_ifsc = None
    u.is_deleted = True
    u.is_suspended = True
    u.id_verified = False
    u.full_name = "Removed Companion"
    u.email = f"deleted_{u.id}_{secrets.token_hex(4)}@deleted.meetzy.in"
    u.phone = f"+910000{u.id:06d}"
    u.bio = ""
    _log_audit(
        db,
        admin.id,
        "companion:archive",
        "companion_profile",
        companion_id,
        f"Archived & anonymized {label} (historical bookings/reports preserved)",
    )
    db.commit()
    return {"message": f"Companion {label} removed from Browse and archived (booking ledger preserved)."}
