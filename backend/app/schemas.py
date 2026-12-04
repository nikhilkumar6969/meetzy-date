from typing import List, Optional
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=180)
    phone: str = Field(min_length=8, max_length=30)
    password: str = Field(min_length=8, max_length=128)
    role: str = Field(default="client")
    age: int = Field(default=22, ge=18, le=100)
    area: str = Field(default="Dalpat Sagar", max_length=80)
    is_18_plus: bool
    terms_accepted: bool = True


class UserProfileUpdate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    area: str = Field(min_length=2, max_length=80)
    bio: str = Field(default="", max_length=600)
    interests: List[str] = Field(default_factory=list)


class LoginRequest(BaseModel):
    identifier: str
    password: str


class DemoLoginRequest(BaseModel):
    role: str = "client"


class SendOtpRequest(BaseModel):
    phone: str


class VerifyOtpRequest(BaseModel):
    phone: str
    code: str


class SendEmailOtpRequest(BaseModel):
    email: Optional[str] = None


class VerifyEmailOtpRequest(BaseModel):
    email: Optional[str] = None
    code: str = Field(min_length=6, max_length=10)


class CompanionProfileUpdate(BaseModel):
    city: str
    area: str = Field(default="Dalpat Sagar", max_length=80)
    age: int = Field(default=23, ge=18, le=90)
    hourly_rate_inr: int = Field(ge=200, le=10000)
    bio: str
    occasions: List[str]
    languages: List[str]
    interests: List[str] = Field(default_factory=list)


class CompanionPayoutUpdate(BaseModel):
    upi_id: str = Field(min_length=3, max_length=120)
    bank_ifsc: str = Field(default="", max_length=20)


class AvailabilityCreate(BaseModel):
    date: str
    start_time: str
    end_time: str


class BookingCreate(BaseModel):
    companion_id: int
    booking_date: str
    start_time: str
    hours: int = Field(ge=1, le=8)
    occasion: str
    meeting_place: str
    conduct_accepted: bool


class BookingCancelRequest(BaseModel):
    reason: str = Field(default="Cancelled by user", max_length=400)


class CreateOrderRequest(BaseModel):
    booking_id: int


class VerifyPaymentRequest(BaseModel):
    booking_id: int
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


class ChatMessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=1500)


class ReviewCreate(BaseModel):
    booking_id: int
    rating: float = Field(ge=1.0, le=5.0)
    comment: str = ""


class EmergencyContactUpsert(BaseModel):
    name: str
    phone: str
    relationship: str = "Family"


class PanicAlertRequest(BaseModel):
    booking_id: int
    location_text: str = ""
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class CheckinRequest(BaseModel):
    booking_id: int
    status: str  # safe | no_reply


class DisputeCreate(BaseModel):
    booking_id: int
    reason: str = Field(min_length=5, max_length=1000)


class ReportCreate(BaseModel):
    reported_user_id: int
    booking_id: Optional[int] = None
    category: str = Field(default="harassment", max_length=60)
    details: str = Field(min_length=5, max_length=1000)


class BlockCreate(BaseModel):
    reason: str = Field(default="", max_length=255)


class AppealCreate(BaseModel):
    reason: str = Field(min_length=10, max_length=1000)


class AdminAppealDecision(BaseModel):
    decision: str  # approved | rejected
    notes: str = ""


class AdminVerifyDecision(BaseModel):
    status: str  # approved | rejected
    notes: str = ""


class AdminReportAction(BaseModel):
    action: str  # ban | unsuspend_dismiss


class AdminDisputeResolve(BaseModel):
    resolution: str  # refund_client | release_companion
    notes: str = ""


class AdminMemberAction(BaseModel):
    action: str  # verify_id | reject_id | suspend | unsuspend | ban | unban
    notes: str = ""


class AdminCompanionCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    display_name: Optional[str] = Field(default=None, max_length=80)
    email: str = Field(min_length=5, max_length=180)
    phone: str = Field(min_length=8, max_length=30)
    password: str = Field(min_length=8, max_length=128)
    age: int = Field(default=23, ge=18, le=90)
    area: str = Field(default="Dalpat Sagar", max_length=80)
    hourly_rate_inr: int = Field(default=350, ge=200, le=10000)
    bio: str = Field(default="Verified 18+ platonic companion in Jagdalpur.", min_length=5, max_length=1000)
    occasions: List[str] = Field(default_factory=lambda: ["Coffee & chat", "City walk"])
    languages: List[str] = Field(default_factory=lambda: ["Hindi", "English"])
    interests: List[str] = Field(default_factory=lambda: ["Chai", "City walks"])
    avatar_color: str = Field(default="plum", max_length=20)
    auto_verify_id: bool = True
    add_starter_slot: bool = True


class AdminCompanionStatusUpdate(BaseModel):
    is_active: bool
