from datetime import datetime, timedelta, timezone
from typing import Dict, List
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session
from ..database import SessionLocal, get_db
from ..deps import get_current_user, require_active_user
from ..models import (
    Appeal,
    Booking,
    CompanionProfile,
    Dispute,
    EmergencyContact,
    Escrow,
    Message,
    Notification,
    Report,
    User,
    UserBlock,
)
from ..safety_engine import moderate_chat_message
from ..schemas import (
    AppealCreate,
    BlockCreate,
    ChatMessageCreate,
    CheckinRequest,
    DisputeCreate,
    EmergencyContactUpsert,
    PanicAlertRequest,
    ReportCreate,
)
from ..security import decode_access_token, send_sms

router = APIRouter(tags=["chat-safety"])


class ConnectionManager:
    def __init__(self) -> None:
        self.rooms: Dict[int, List[WebSocket]] = {}

    async def connect(self, booking_id: int, ws: WebSocket) -> None:
        await ws.accept()
        self.rooms.setdefault(booking_id, []).append(ws)

    def disconnect(self, booking_id: int, ws: WebSocket) -> None:
        conns = self.rooms.get(booking_id, [])
        if ws in conns:
            conns.remove(ws)

    async def broadcast(self, booking_id: int, payload: dict) -> None:
        for ws in list(self.rooms.get(booking_id, [])):
            try:
                await ws.send_json(payload)
            except Exception:
                self.disconnect(booking_id, ws)


manager = ConnectionManager()


def _verify_booking_participant(booking_id: int, user: User, db: Session):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")
    comp = db.query(CompanionProfile).filter(CompanionProfile.id == booking.companion_id).first()
    allowed_ids = {booking.client_id}
    if comp:
        allowed_ids.add(comp.user_id)
    if user.id not in allowed_ids and user.role != "admin":
        raise HTTPException(status_code=403, detail="Not a participant of this booking.")
    return booking, comp


def _check_not_blocked(booking: Booking, comp: CompanionProfile | None, db: Session) -> None:
    if not comp:
        return
    blocked = (
        db.query(UserBlock)
        .filter(
            ((UserBlock.blocker_id == booking.client_id) & (UserBlock.blocked_id == comp.user_id))
            | ((UserBlock.blocker_id == comp.user_id) & (UserBlock.blocked_id == booking.client_id))
        )
        .first()
    )
    if blocked:
        raise HTTPException(status_code=403, detail="Messaging disabled because one user has blocked the other.")


def _process_chat_message(booking: Booking, user: User, content: str, db: Session) -> dict:
    confirmed = booking.status in ("confirmed", "paid", "in_progress", "completed", "disputed")
    mod = moderate_chat_message(content, confirmed)

    if not mod["allowed"]:
        if mod.get("flagged"):
            user.offense_count += 1
            if user.offense_count >= 2:
                user.is_suspended = True
            db.add(
                Report(
                    reporter_id=None,
                    reported_user_id=user.id,
                    booking_id=booking.id,
                    category="solicitation_filter",
                    details=f"Chat moderation flag #{user.offense_count}: '{content[:160]}'. Auto-suspended={user.is_suspended}",
                    status="open",
                )
            )
            db.add(
                Message(
                    booking_id=booking.id,
                    sender_id=user.id,
                    content="[Message blocked by Meetzy safety filter]",
                    flagged=True,
                    flag_reason=mod["reason"],
                )
            )
            db.commit()
        return {"ok": False, "flagged": bool(mod.get("flagged")), "detail": mod["reason"], "suspended": user.is_suspended}

    msg = Message(booking_id=booking.id, sender_id=user.id, content=content.strip(), flagged=False)
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return {
        "ok": True,
        "message": {
            "id": msg.id,
            "booking_id": msg.booking_id,
            "sender_id": msg.sender_id,
            "sender_name": user.full_name,
            "content": msg.content,
            "created_at": msg.created_at.isoformat() if msg.created_at else "",
        },
    }


@router.get("/api/chat/{booking_id}/messages")
def get_messages(
    booking_id: int,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    _verify_booking_participant(booking_id, user, db)
    rows = db.query(Message).filter(Message.booking_id == booking_id).order_by(Message.id.asc()).all()
    res = []
    for m in rows:
        sender = db.query(User).filter(User.id == m.sender_id).first()
        res.append(
            {
                "id": m.id,
                "booking_id": m.booking_id,
                "sender_id": m.sender_id,
                "sender_name": sender.full_name if sender else "User",
                "content": m.content,
                "flagged": m.flagged,
                "created_at": m.created_at.isoformat() if m.created_at else "",
            }
        )
    return res


@router.post("/api/chat/{booking_id}/messages")
async def post_message(
    booking_id: int,
    payload: ChatMessageCreate,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    booking, comp = _verify_booking_participant(booking_id, user, db)
    _check_not_blocked(booking, comp, db)
    outcome = _process_chat_message(booking, user, payload.content, db)
    if not outcome["ok"]:
        raise HTTPException(status_code=400, detail=outcome["detail"])
    await manager.broadcast(booking_id, {"type": "message", "message": outcome["message"]})
    return outcome["message"]


@router.websocket("/ws/chat/{booking_id}")
async def websocket_chat(websocket: WebSocket, booking_id: int, token: str = ""):
    db = SessionLocal()
    try:
        payload = decode_access_token(token)
        if not payload or not payload.get("sub"):
            await websocket.close(code=4401)
            return
        user = db.query(User).filter(User.id == int(payload["sub"])).first()
        if not user or user.is_suspended or user.is_banned or user.is_deleted:
            await websocket.close(code=4403)
            return

        try:
            booking, comp = _verify_booking_participant(booking_id, user, db)
            _check_not_blocked(booking, comp, db)
        except HTTPException:
            await websocket.close(code=4403)
            return

        await manager.connect(booking_id, websocket)
        while True:
            data = await websocket.receive_json()
            content = str(data.get("content", ""))
            db.refresh(user)
            db.refresh(booking)
            if user.is_suspended or user.is_banned:
                await websocket.send_json({"type": "error", "detail": "Account suspended pending admin review."})
                await websocket.close(code=4403)
                break
            try:
                _check_not_blocked(booking, comp, db)
            except HTTPException:
                await websocket.send_json({"type": "error", "detail": "Messaging blocked between users."})
                await websocket.close(code=4403)
                break
            outcome = _process_chat_message(booking, user, content, db)
            if not outcome["ok"]:
                await websocket.send_json(
                    {
                        "type": "flagged" if outcome.get("flagged") else "error",
                        "detail": outcome["detail"],
                        "suspended": outcome.get("suspended", False),
                    }
                )
            else:
                await manager.broadcast(booking_id, {"type": "message", "message": outcome["message"]})
    except WebSocketDisconnect:
        manager.disconnect(booking_id, websocket)
    finally:
        db.close()


@router.post("/api/safety/block/{target_user_id}")
def block_user(
    target_user_id: int,
    payload: BlockCreate = BlockCreate(),
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    if target_user_id == user.id:
        raise HTTPException(status_code=400, detail="You cannot block yourself.")
    target = db.query(User).filter(User.id == target_user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    existing = (
        db.query(UserBlock)
        .filter(UserBlock.blocker_id == user.id, UserBlock.blocked_id == target_user_id)
        .first()
    )
    if not existing:
        db.add(UserBlock(blocker_id=user.id, blocked_id=target_user_id, reason=payload.reason.strip()))
        db.commit()
    return {"message": f"{target.full_name} blocked. They can no longer message or book with you."}


@router.delete("/api/safety/block/{target_user_id}")
def unblock_user(
    target_user_id: int,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    row = (
        db.query(UserBlock)
        .filter(UserBlock.blocker_id == user.id, UserBlock.blocked_id == target_user_id)
        .first()
    )
    if row:
        db.delete(row)
        db.commit()
    return {"message": "User unblocked."}


@router.get("/api/safety/blocks")
def list_blocked_users(user: User = Depends(require_active_user), db: Session = Depends(get_db)):
    rows = db.query(UserBlock).filter(UserBlock.blocker_id == user.id).all()
    out = []
    for r in rows:
        t = db.query(User).filter(User.id == r.blocked_id).first()
        out.append({"user_id": r.blocked_id, "name": t.full_name if t else "User", "reason": r.reason})
    return out


@router.post("/api/safety/report")
def report_user(
    payload: ReportCreate,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    if payload.reported_user_id == user.id:
        raise HTTPException(status_code=400, detail="Cannot report yourself.")
    target = db.query(User).filter(User.id == payload.reported_user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="Reported user not found.")

    rep = Report(
        reporter_id=user.id,
        reported_user_id=target.id,
        booking_id=payload.booking_id,
        category=payload.category.strip(),
        details=payload.details.strip(),
        status="open",
    )
    db.add(rep)
    db.commit()
    return {"message": "Report submitted to Meetzy Trust & Safety.", "id": rep.id}


@router.post("/api/safety/appeal")
def submit_suspension_appeal(
    payload: AppealCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not user.is_suspended:
        raise HTTPException(status_code=400, detail="Account is not suspended.")
    if user.is_banned:
        raise HTTPException(status_code=403, detail="Permanently banned accounts cannot be appealed.")
    ap = Appeal(user_id=user.id, reason=payload.reason.strip(), status="open")
    db.add(ap)
    db.commit()
    return {"message": "Suspension appeal submitted for Admin review.", "id": ap.id}


@router.get("/api/notifications")
def get_notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == user.id)
        .order_by(Notification.id.desc())
        .limit(30)
        .all()
    )
    return [
        {
            "id": n.id,
            "title": n.title,
            "body": n.body,
            "link": n.link,
            "is_read": n.is_read,
            "created_at": n.created_at.isoformat() if n.created_at else "",
        }
        for n in rows
    ]


@router.post("/api/notifications/{notif_id}/read")
def mark_notification_read(
    notif_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    n = db.query(Notification).filter(Notification.id == notif_id, Notification.user_id == user.id).first()
    if n:
        n.is_read = True
        db.commit()
    return {"status": "ok"}


@router.post("/api/notifications/read-all")
def mark_all_notifications_read(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(Notification).filter(Notification.user_id == user.id, Notification.is_read.is_(False)).update(
        {"is_read": True}
    )
    db.commit()
    return {"status": "ok"}


@router.get("/api/safety/emergency-contact")
def get_emergency_contact(user: User = Depends(require_active_user), db: Session = Depends(get_db)):
    ec = db.query(EmergencyContact).filter(EmergencyContact.user_id == user.id).first()
    if not ec:
        return {"name": "", "phone": "", "relationship": "Family"}
    return {"name": ec.name, "phone": ec.phone, "relationship": ec.relationship_label}


@router.post("/api/safety/emergency-contact")
def upsert_emergency_contact(
    payload: EmergencyContactUpsert,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    ec = db.query(EmergencyContact).filter(EmergencyContact.user_id == user.id).first()
    if ec:
        ec.name = payload.name.strip()
        ec.phone = payload.phone.strip()
        ec.relationship_label = payload.relationship.strip()
    else:
        ec = EmergencyContact(
            user_id=user.id,
            name=payload.name.strip(),
            phone=payload.phone.strip(),
            relationship_label=payload.relationship.strip(),
        )
        db.add(ec)
    db.commit()
    return {"message": "Emergency contact saved."}


@router.post("/api/safety/panic")
def trigger_panic_alert(
    payload: PanicAlertRequest,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    booking, comp = _verify_booking_participant(payload.booking_id, user, db)
    ec = db.query(EmergencyContact).filter(EmergencyContact.user_id == user.id).first()

    other_user_id = comp.user_id if (comp and user.id == booking.client_id) else booking.client_id
    loc = payload.location_text or booking.meeting_place
    sms_body = (
        f"MEETZY SAFETY ALERT: {user.full_name} tapped 'I feel unsafe' during booking #{booking.id} "
        f"({booking.occasion}) at {booking.meeting_place}. Live location: {loc}. Please check in or call 112."
    )

    sms_result = {"provider": "none", "status": "no_contact_saved"}
    if ec and ec.phone:
        sms_result = send_sms(ec.phone, sms_body)

    db.add(
        Report(
            reporter_id=user.id,
            reported_user_id=other_user_id,
            booking_id=booking.id,
            category="panic_alert",
            details=f"PANIC BUTTON triggered by {user.full_name}. Venue: {booking.meeting_place}. Location: {loc}.",
            status="open",
        )
    )
    db.commit()

    return {
        "message": (
            f"Safety alert sent to emergency contact ({ec.name} · {ec.phone}) and Meetzy Trust & Safety."
            if ec
            else "Safety alert sent to Meetzy Trust & Safety! Add an emergency contact for SMS alerts too."
        ),
        "sms": sms_result,
    }


@router.post("/api/safety/checkin")
def safety_checkin(
    payload: CheckinRequest,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    booking, comp = _verify_booking_participant(payload.booking_id, user, db)
    if payload.status == "safe":
        booking.checkin_confirmed = True
        db.commit()
        return {"message": "15-minute check-in confirmed: Safe."}

    booking.checkin_alerted = True
    ec = db.query(EmergencyContact).filter(EmergencyContact.user_id == user.id).first()
    other_user_id = comp.user_id if (comp and user.id == booking.client_id) else booking.client_id
    if ec and ec.phone:
        send_sms(
            ec.phone,
            f"MEETZY 15-MIN CHECK-IN ALERT: {user.full_name} did not respond to the 15-minute safety check-in "
            f"for booking #{booking.id} at {booking.meeting_place}.",
        )
    db.add(
        Report(
            reporter_id=user.id,
            reported_user_id=other_user_id,
            booking_id=booking.id,
            category="checkin_timeout",
            details=f"No reply to 15-minute post-start check-in for booking #{booking.id} at {booking.meeting_place}.",
            status="open",
        )
    )
    db.commit()
    return {"message": "No-reply 15-minute check-in alert dispatched to emergency contact & Admin."}


@router.post("/api/disputes")
def open_dispute(
    payload: DisputeCreate,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    booking, _ = _verify_booking_participant(payload.booking_id, user, db)
    if booking.completed_at:
        completed_at = booking.completed_at
        if completed_at.tzinfo is None:
            completed_at = completed_at.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) - completed_at > timedelta(hours=24):
            raise HTTPException(
                status_code=400,
                detail="Disputes must be filed within 24 hours of meeting completion.",
            )

    dispute = Dispute(
        booking_id=booking.id,
        opened_by_id=user.id,
        reason=payload.reason.strip(),
        status="open",
    )
    db.add(dispute)
    booking.status = "disputed"

    escrow = db.query(Escrow).filter(Escrow.booking_id == booking.id).first()
    if escrow and escrow.status in ("held", "released"):
        escrow.status = "frozen_dispute"

    db.commit()
    return {"message": "Dispute opened within 24h window. Escrow frozen pending admin review.", "id": dispute.id}
