from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.orm import Session
from ..database import get_db
from ..deps import require_active_user
from ..models import Availability, CompanionProfile, Review, User, UserBlock
from ..schemas import AvailabilityCreate, CompanionPayoutUpdate, CompanionProfileUpdate
from ..security import decode_access_token

router = APIRouter(prefix="/api/companions", tags=["companions"])


def _optional_user_id(authorization: Optional[str]) -> Optional[int]:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    payload = decode_access_token(authorization.split(" ", 1)[1].strip())
    if payload and payload.get("sub"):
        return int(payload["sub"])
    return None


def serialize_companion(cp: CompanionProfile, db: Session, include_payout: bool = False) -> dict:
    user = db.query(User).filter(User.id == cp.user_id).first()
    slots = (
        db.query(Availability)
        .filter(Availability.companion_id == cp.id)
        .order_by(Availability.date.asc())
        .all()
    )
    reviews = (
        db.query(Review)
        .filter(Review.reviewee_id == cp.user_id)
        .order_by(Review.created_at.desc())
        .limit(10)
        .all()
    )
    serialized_reviews = []
    for r in reviews:
        reviewer = db.query(User).filter(User.id == r.reviewer_id).first()
        serialized_reviews.append(
            {
                "id": r.id,
                "reviewer_name": reviewer.full_name if reviewer else "Verified Client",
                "rating": r.rating,
                "comment": r.comment,
                "created_at": r.created_at.date().isoformat() if r.created_at else "",
            }
        )

    data = {
        "id": cp.id,
        "user_id": cp.user_id,
        "display_name": cp.display_name,
        "city": cp.city,
        "area": cp.area,
        "age": cp.age,
        "hourly_rate_inr": cp.hourly_rate_inr,
        "bio": cp.bio,
        "occasions": cp.occasions or [],
        "languages": cp.languages or [],
        "interests": cp.interests or [],
        "response_time_mins": cp.response_time_mins,
        "avatar_color": cp.avatar_color,
        "rating_avg": cp.rating_avg,
        "review_count": cp.review_count,
        "id_verified": bool(user and user.id_verified),
        "availability_dates": sorted({s.date for s in slots if not s.is_booked}),
        "availability_slots": [
            {
                "id": s.id,
                "date": s.date,
                "start_time": s.start_time,
                "end_time": s.end_time,
                "is_booked": s.is_booked,
            }
            for s in slots
        ],
        "reviews": serialized_reviews,
    }
    if include_payout:
        data["upi_id"] = cp.upi_id or ""
        data["bank_ifsc"] = cp.bank_ifsc or ""
    return data


@router.get("")
def list_companions(
    occasion: Optional[str] = None,
    city: Optional[str] = None,
    area: Optional[str] = None,
    min_age: Optional[int] = None,
    max_age: Optional[int] = None,
    interest: Optional[str] = None,
    max_price: Optional[int] = None,
    min_rating: Optional[float] = None,
    language: Optional[str] = None,
    date: Optional[str] = None,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    viewer_id = _optional_user_id(authorization)
    blocked_user_ids = set()
    if viewer_id:
        blocks = (
            db.query(UserBlock)
            .filter((UserBlock.blocker_id == viewer_id) | (UserBlock.blocked_id == viewer_id))
            .all()
        )
        for bl in blocks:
            blocked_user_ids.add(bl.blocked_id if bl.blocker_id == viewer_id else bl.blocker_id)

    profiles = db.query(CompanionProfile).filter(CompanionProfile.is_active.is_(True)).all()
    result = []
    for cp in profiles:
        u = db.query(User).filter(User.id == cp.user_id).first()
        if not u or not u.id_verified or u.is_suspended or u.is_banned or u.is_deleted:
            continue
        if cp.user_id in blocked_user_ids:
            continue
        item = serialize_companion(cp, db)
        if occasion and occasion != "All" and occasion not in item["occasions"]:
            continue
        if city and city != "All" and item["city"].lower() != city.lower():
            continue
        if area and area != "All" and area.lower() not in (item["area"] or "").lower():
            continue
        if min_age is not None and item["age"] < min_age:
            continue
        if max_age is not None and item["age"] > max_age:
            continue
        if interest and interest != "All" and not any(interest.lower() in i.lower() for i in item["interests"]):
            continue
        if max_price is not None and item["hourly_rate_inr"] > max_price:
            continue
        if min_rating is not None and item["rating_avg"] < min_rating:
            continue
        if language and language != "All" and language not in item["languages"]:
            continue
        if date and date not in item["availability_dates"]:
            continue
        result.append(item)
    return result


@router.get("/me/profile")
def get_my_companion_profile(
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    cp = db.query(CompanionProfile).filter(CompanionProfile.user_id == user.id).first()
    if not cp:
        raise HTTPException(status_code=404, detail="Companion profile not found.")
    return serialize_companion(cp, db, include_payout=True)


@router.put("/me/profile")
def update_my_companion_profile(
    payload: CompanionProfileUpdate,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    cp = db.query(CompanionProfile).filter(CompanionProfile.user_id == user.id).first()
    if not cp:
        raise HTTPException(status_code=404, detail="Companion profile not found.")
    if payload.city.strip().lower() != "jagdalpur":
        raise HTTPException(
            status_code=400,
            detail="Meetzy is exclusively available in Jagdalpur right now. Other cities are not supported.",
        )
    cp.city = "Jagdalpur"
    cp.area = payload.area.strip()
    cp.age = payload.age
    cp.hourly_rate_inr = payload.hourly_rate_inr
    cp.bio = payload.bio.strip()
    cp.occasions = payload.occasions
    cp.languages = payload.languages
    cp.interests = payload.interests
    user.area = cp.area
    user.age = cp.age
    db.commit()
    db.refresh(cp)
    return serialize_companion(cp, db, include_payout=True)


@router.put("/me/payout-details")
def update_payout_details(
    payload: CompanionPayoutUpdate,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    cp = db.query(CompanionProfile).filter(CompanionProfile.user_id == user.id).first()
    if not cp:
        raise HTTPException(status_code=404, detail="Companion profile not found.")
    if "@" not in payload.upi_id:
        raise HTTPException(status_code=400, detail="Enter a valid UPI ID (e.g., name@okaxis).")
    cp.upi_id = payload.upi_id.strip()
    cp.bank_ifsc = payload.bank_ifsc.strip().upper()
    db.commit()
    return {"message": "UPI / Bank payout details saved for 85% escrow releases."}


@router.post("/me/availability")
def add_availability(
    payload: AvailabilityCreate,
    user: User = Depends(require_active_user),
    db: Session = Depends(get_db),
):
    cp = db.query(CompanionProfile).filter(CompanionProfile.user_id == user.id).first()
    if not cp:
        raise HTTPException(status_code=404, detail="Companion profile not found.")
    slot = Availability(
        companion_id=cp.id,
        date=payload.date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        is_booked=False,
    )
    db.add(slot)
    db.commit()
    db.refresh(slot)
    return {"id": slot.id, "date": slot.date, "start_time": slot.start_time, "end_time": slot.end_time}


@router.get("/{companion_id}")
def get_companion(companion_id: int, db: Session = Depends(get_db)):
    cp = db.query(CompanionProfile).filter(CompanionProfile.id == companion_id).first()
    if not cp or not cp.is_active:
        raise HTTPException(status_code=404, detail="Companion not found.")
    u = db.query(User).filter(User.id == cp.user_id).first()
    if not u or u.is_banned or u.is_deleted:
        raise HTTPException(status_code=404, detail="Companion not available.")
    return serialize_companion(cp, db)
