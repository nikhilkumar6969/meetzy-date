from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from .database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(180), unique=True, nullable=False, index=True)
    phone = Column(String(30), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="client")  # client | companion | admin
    age = Column(Integer, nullable=False, default=22)
    area = Column(String(80), nullable=False, default="Dalpat Sagar")
    bio = Column(Text, nullable=False, default="")
    interests = Column(JSON, nullable=False, default=list)
    is_18_plus = Column(Boolean, nullable=False, default=False)
    email_verified = Column(Boolean, nullable=False, default=False)
    phone_verified = Column(Boolean, nullable=False, default=False)
    id_verified = Column(Boolean, nullable=False, default=False)
    id_verification_status = Column(
        String(30), nullable=False, default="unsubmitted"
    )  # unsubmitted|pending|approved|rejected
    rating_avg = Column(Float, nullable=False, default=5.0)
    rating_count = Column(Integer, nullable=False, default=0)
    offense_count = Column(Integer, nullable=False, default=0)
    is_suspended = Column(Boolean, nullable=False, default=False)
    is_banned = Column(Boolean, nullable=False, default=False)
    is_deleted = Column(Boolean, nullable=False, default=False)
    terms_accepted_at = Column(DateTime(timezone=True), nullable=True)
    privacy_accepted_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    companion_profile = relationship("CompanionProfile", back_populates="user", uselist=False)
    emergency_contacts = relationship("EmergencyContact", back_populates="user")


class CompanionProfile(Base):
    __tablename__ = "companion_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    display_name = Column(String(80), nullable=False)
    city = Column(String(80), nullable=False, index=True, default="Jagdalpur")
    area = Column(String(80), nullable=False, index=True, default="Dalpat Sagar")
    age = Column(Integer, nullable=False, default=23)
    hourly_rate_inr = Column(Integer, nullable=False, default=350)
    bio = Column(Text, nullable=False, default="")
    occasions = Column(JSON, nullable=False, default=list)
    languages = Column(JSON, nullable=False, default=list)
    interests = Column(JSON, nullable=False, default=list)
    response_time_mins = Column(Integer, nullable=False, default=15)
    avatar_color = Column(String(20), nullable=False, default="lilac")
    rating_avg = Column(Float, nullable=False, default=5.0)
    review_count = Column(Integer, nullable=False, default=0)
    upi_id = Column(String(120), nullable=True)
    bank_ifsc = Column(String(20), nullable=True)
    razorpay_fund_account_id = Column(String(120), nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("User", back_populates="companion_profile")
    availability_slots = relationship("Availability", back_populates="companion")


class Availability(Base):
    __tablename__ = "availability"

    id = Column(Integer, primary_key=True, index=True)
    companion_id = Column(Integer, ForeignKey("companion_profiles.id"), nullable=False, index=True)
    date = Column(String(20), nullable=False)
    start_time = Column(String(10), nullable=False)
    end_time = Column(String(10), nullable=False)
    is_booked = Column(Boolean, nullable=False, default=False)

    companion = relationship("CompanionProfile", back_populates="availability_slots")


class Booking(Base):
    __tablename__ = "bookings"

    id = Column(Integer, primary_key=True, index=True)
    client_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    companion_id = Column(Integer, ForeignKey("companion_profiles.id"), nullable=False, index=True)
    booking_date = Column(String(20), nullable=False)
    start_time = Column(String(10), nullable=False)
    hours = Column(Integer, nullable=False)
    occasion = Column(String(80), nullable=False)
    meeting_place = Column(String(200), nullable=False)
    conduct_accepted = Column(Boolean, nullable=False, default=False)
    total_amount_inr = Column(Integer, nullable=False)
    platform_fee_inr = Column(Integer, nullable=False)
    companion_payout_inr = Column(Integer, nullable=False)
    status = Column(
        String(30), nullable=False, default="requested"
    )  # requested|accepted|declined|cancelled|paid|in_progress|completed|ended_early|disputed|refunded
    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    checkin_confirmed = Column(Boolean, nullable=False, default=False)
    checkin_alerted = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Payment(Base):
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True, index=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"), nullable=False, index=True)
    razorpay_order_id = Column(String(120), nullable=False, unique=True)
    razorpay_payment_id = Column(String(120), nullable=True)
    razorpay_signature = Column(String(255), nullable=True)
    amount_inr = Column(Integer, nullable=False)
    currency = Column(String(10), nullable=False, default="INR")
    mode = Column(String(20), nullable=False, default="test")
    status = Column(String(30), nullable=False, default="created")  # created|captured|failed|refunded
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Escrow(Base):
    __tablename__ = "escrow"

    id = Column(Integer, primary_key=True, index=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"), unique=True, nullable=False, index=True)
    payment_id = Column(Integer, ForeignKey("payments.id"), nullable=False)
    total_amount_inr = Column(Integer, nullable=False)
    platform_fee_inr = Column(Integer, nullable=False)
    companion_amount_inr = Column(Integer, nullable=False)
    status = Column(String(30), nullable=False, default="held")  # held|frozen_dispute|released|refunded
    payout_reference = Column(String(120), nullable=True)
    held_at = Column(DateTime(timezone=True), default=utcnow)
    released_at = Column(DateTime(timezone=True), nullable=True)


class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"), nullable=False, index=True)
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    content = Column(Text, nullable=False)
    flagged = Column(Boolean, nullable=False, default=False)
    flag_reason = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Review(Base):
    __tablename__ = "reviews"

    id = Column(Integer, primary_key=True, index=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"), nullable=False, index=True)
    reviewer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    reviewee_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    rating = Column(Float, nullable=False)
    comment = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True)
    reporter_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    reported_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"), nullable=True)
    category = Column(String(60), nullable=False)
    details = Column(Text, nullable=False)
    status = Column(String(30), nullable=False, default="open")  # open|dismissed|banned
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Dispute(Base):
    __tablename__ = "disputes"

    id = Column(Integer, primary_key=True, index=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"), nullable=False, index=True)
    opened_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    reason = Column(Text, nullable=False)
    status = Column(String(30), nullable=False, default="open")  # open|resolved_refund|resolved_release
    resolution_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    resolved_at = Column(DateTime(timezone=True), nullable=True)


class IDVerification(Base):
    __tablename__ = "id_verifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    document_type = Column(String(60), nullable=False)
    document_ref = Column(String(120), nullable=False)
    id_image_url = Column(String(255), nullable=True)
    selfie_image_url = Column(String(255), nullable=True)
    status = Column(String(30), nullable=False, default="pending")  # pending|approved|rejected
    admin_notes = Column(Text, nullable=True)
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)


class EmergencyContact(Base):
    __tablename__ = "emergency_contacts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    name = Column(String(120), nullable=False)
    phone = Column(String(30), nullable=False)
    relationship_label = Column(String(60), nullable=False, default="Family")
    created_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("User", back_populates="emergency_contacts")


class OTPCode(Base):
    __tablename__ = "otp_codes"

    id = Column(Integer, primary_key=True, index=True)
    phone = Column(String(30), nullable=False, index=True)
    code_hash = Column(String(128), nullable=False)
    attempts = Column(Integer, nullable=False, default=0)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    consumed = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class EmailOTPCode(Base):
    __tablename__ = "email_otp_codes"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(180), nullable=False, index=True)
    code_hash = Column(String(128), nullable=False)
    attempts = Column(Integer, nullable=False, default=0)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    consumed = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    action = Column(String(80), nullable=False)
    target_type = Column(String(40), nullable=False)
    target_id = Column(Integer, nullable=True)
    details = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow)


class UserBlock(Base):
    __tablename__ = "user_blocks"
    __table_args__ = (UniqueConstraint("blocker_id", "blocked_id", name="uq_user_block"),)

    id = Column(Integer, primary_key=True, index=True)
    blocker_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    blocked_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    reason = Column(String(255), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String(120), nullable=False)
    body = Column(Text, nullable=False)
    link = Column(String(180), nullable=False, default="/")
    is_read = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Appeal(Base):
    __tablename__ = "appeals"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    reason = Column(Text, nullable=False)
    status = Column(String(30), nullable=False, default="open")  # open|approved|rejected
    admin_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
