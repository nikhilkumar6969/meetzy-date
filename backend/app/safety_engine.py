import re
from typing import Optional, Tuple

PRIVATE_PLACE_PATTERNS = [
    re.compile(r"\b(my|your|own|private)\s+(home|house|flat|apartment|room|place|bedroom|villa|pg|hostel)\b", re.I),
    re.compile(r"\b(flat|apartment|bhk|bungalow|pg|hostel|dorm|oyo|hotel\s*room|guest\s*house|air\s*bnb|airbnb|residence|quarter)\b", re.I),
    re.compile(r"\b(room\s*no\.?|flat\s*no\.?|house\s*no\.?|door\s*no\.?|floor\s*\d+)\b", re.I),
]

SOLICITATION_PATTERNS = [
    re.compile(
        r"\b(sex|sexual|nude|nudes|kiss|make\s*out|cuddle|hookup|hook\s*up|escort|happy\s*ending|intimate|romantic|date\s*me|girlfriend|boyfriend|bed|oyo|hotel\s*room|massage)\b",
        re.I,
    )
]

CONTACT_PATTERNS = [
    re.compile(r"(\+?91[\s-]?)?[6-9]\d{9}\b"),
    re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"),
    re.compile(r"\b(whatsapp|telegram|insta|instagram|snapchat|snap|signal)\s*[:@-]?\s*[a-zA-Z0-9._]+", re.I),
]


def validate_public_meeting_place(place: str) -> Tuple[bool, Optional[str]]:
    cleaned = (place or "").strip()
    if len(cleaned) < 5:
        return False, "Please provide a specific public venue name and area (at least 5 characters)."
    for pattern in PRIVATE_PLACE_PATTERNS:
        if pattern.search(cleaned):
            return (
                False,
                "Private residences, flats, PGs, and hotel rooms are blocked. Meetzy meetings must happen in public places.",
            )
    return True, None


def moderate_chat_message(text: str, is_booking_confirmed: bool) -> dict:
    cleaned = (text or "").strip()
    if not cleaned:
        return {"allowed": False, "flagged": False, "reason": "Message cannot be empty."}

    for pattern in SOLICITATION_PATTERNS:
        match = pattern.search(cleaned)
        if match:
            return {
                "allowed": False,
                "flagged": True,
                "reason": f"Flagged for romantic/sexual solicitation ('{match.group(0)}'). Repeat offenses trigger automatic suspension.",
            }

    if not is_booking_confirmed:
        for pattern in CONTACT_PATTERNS:
            if pattern.search(cleaned):
                return {
                    "allowed": False,
                    "flagged": False,
                    "contact_blocked": True,
                    "reason": "Phone numbers, emails, and external handles are hidden until the booking is confirmed and paid in escrow.",
                }

    return {"allowed": True, "flagged": False}
