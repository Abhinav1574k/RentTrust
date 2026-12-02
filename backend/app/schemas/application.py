"""Pydantic schemas for Phase 6 rental applications, visit scheduling, and notifications."""

from datetime import date, datetime, timezone
from typing import Any, Dict, List, Literal, Optional
from zoneinfo import ZoneInfo

from pydantic import BaseModel, Field, field_validator, model_validator

IST_TZ = ZoneInfo("Asia/Kolkata")

ApplicationStatus = Literal[
    "submitted",
    "under_review",
    "visit_proposed",
    "visit_confirmed",
    "visit_cancelled",
    "completed",
    "declined",
    "withdrawn",
]

VisitSlotStatus = Literal[
    "proposed",
    "confirmed",
    "cancelled",
    "superseded",
    "completed",
]

VisitOverallStatus = Literal[
    "none",
    "proposed",
    "confirmed",
    "cancelled",
    "completed",
]

ACTIVE_APPLICATION_STATUSES = {
    "submitted",
    "under_review",
    "visit_proposed",
    "visit_confirmed",
    "visit_cancelled",
}

TERMINAL_APPLICATION_STATUSES = {
    "completed",
    "declined",
    "withdrawn",
}

REAPPLICABLE_STATUSES = {"declined", "withdrawn"}

MIN_VISIT_DURATION_MINUTES = 15
MAX_VISIT_DURATION_MINUTES = 180


def normalize_datetime_to_utc(dt: datetime) -> datetime:
    """Normalize a datetime to UTC. Naive datetimes are interpreted in Asia/Kolkata."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=IST_TZ).astimezone(timezone.utc)
    return dt.astimezone(timezone.utc)


def format_ist_window(start_utc: datetime, end_utc: datetime) -> str:
    """Format a UTC start/end window cleanly in Asia/Kolkata for UI consistency."""
    s_ist = normalize_datetime_to_utc(start_utc).astimezone(IST_TZ)
    e_ist = normalize_datetime_to_utc(end_utc).astimezone(IST_TZ)
    if s_ist.date() == e_ist.date():
        return f"{s_ist.strftime('%d %b %Y, %I:%M %p')} – {e_ist.strftime('%I:%M %p')} IST"
    return f"{s_ist.strftime('%d %b %Y, %I:%M %p')} – {e_ist.strftime('%d %b %Y, %I:%M %p')} IST"


# ---------------------------------------------------------------------------
# Request Schemas
# ---------------------------------------------------------------------------


class ApplicationCreateRequest(BaseModel):
    """Tenant payload to submit a rental application for a published property."""

    property_id: str = Field(..., min_length=4, max_length=100)
    application_message: str = Field(..., min_length=10, max_length=1500)
    proposed_move_in_date: Optional[date] = None
    preferred_visit_slots: List[str] = Field(default_factory=list, max_length=3)

    @field_validator("property_id", "application_message")
    @classmethod
    def strip_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("application_message")
    @classmethod
    def check_message_length(cls, value: str) -> str:
        if len(value.strip()) < 10:
            raise ValueError("Application message must be at least 10 characters.")
        return value.strip()

    @field_validator("proposed_move_in_date")
    @classmethod
    def validate_move_in_date(cls, value: Optional[date]) -> Optional[date]:
        if value is not None:
            today_ist = datetime.now(IST_TZ).date()
            if value < today_ist:
                raise ValueError("Proposed move-in date cannot be in the past.")
        return value

    @field_validator("preferred_visit_slots")
    @classmethod
    def clean_preferred_slots(cls, value: List[str]) -> List[str]:
        cleaned: List[str] = []
        for item in value:
            norm = " ".join(item.strip().split())
            if norm:
                if len(norm) > 120:
                    raise ValueError("Each preferred visit note must be 120 characters or fewer.")
                cleaned.append(norm)
        return cleaned[:3]


class ApplicationReviewRequest(BaseModel):
    review_notes: Optional[str] = Field(default=None, max_length=600)

    @field_validator("review_notes")
    @classmethod
    def strip_notes(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ApplicationDeclineRequest(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=600)

    @field_validator("reason")
    @classmethod
    def strip_reason(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ApplicationWithdrawRequest(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=600)

    @field_validator("reason")
    @classmethod
    def strip_reason(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class VisitSlotInputSchema(BaseModel):
    """Single proposed visit slot validated and normalized to UTC."""

    start_datetime: datetime
    end_datetime: datetime
    notes: Optional[str] = Field(default=None, max_length=200)

    @field_validator("notes")
    @classmethod
    def strip_notes(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @model_validator(mode="after")
    def validate_slot_times(self) -> "VisitSlotInputSchema":
        start_utc = normalize_datetime_to_utc(self.start_datetime)
        end_utc = normalize_datetime_to_utc(self.end_datetime)

        if end_utc <= start_utc:
            raise ValueError("Visit slot end time must be after start time.")

        duration_minutes = int((end_utc - start_utc).total_seconds() // 60)
        if duration_minutes < MIN_VISIT_DURATION_MINUTES:
            raise ValueError(
                f"Visit duration must be at least {MIN_VISIT_DURATION_MINUTES} minutes."
            )
        if duration_minutes > MAX_VISIT_DURATION_MINUTES:
            raise ValueError(
                f"Visit duration cannot exceed {MAX_VISIT_DURATION_MINUTES} minutes."
            )

        now_utc = datetime.now(timezone.utc)
        if start_utc <= now_utc:
            raise ValueError("Visit slot start time must be in the future.")

        self.start_datetime = start_utc
        self.end_datetime = end_utc
        return self


class VisitProposeRequest(BaseModel):
    """Owner proposes 1 to 5 non-overlapping future visit slots."""

    slots: List[VisitSlotInputSchema] = Field(..., min_length=1, max_length=5)

    @model_validator(mode="after")
    def validate_non_overlapping(self) -> "VisitProposeRequest":
        sorted_slots = sorted(self.slots, key=lambda s: s.start_datetime)
        for i in range(len(sorted_slots) - 1):
            if sorted_slots[i].end_datetime > sorted_slots[i + 1].start_datetime:
                raise ValueError("Proposed visit slots must not overlap with each other.")
        return self


class VisitConfirmRequest(BaseModel):
    slot_id: str = Field(..., min_length=4, max_length=100)


class VisitCancelRequest(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=500)

    @field_validator("reason")
    @classmethod
    def strip_reason(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class VisitCompleteRequest(BaseModel):
    completion_notes: Optional[str] = Field(default=None, max_length=600)

    @field_validator("completion_notes")
    @classmethod
    def strip_notes(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


# ---------------------------------------------------------------------------
# Response Schemas
# ---------------------------------------------------------------------------


class ApplicationPropertySummary(BaseModel):
    property_id: str
    title: str
    property_type: str
    locality: str
    city: str
    state: str
    rent_amount: int
    security_deposit: int
    primary_image_url: Optional[str] = None
    listing_status: str
    owner_display_name: str
    owner_verification_status: str
    property_verification_status: str


class ApplicationApplicantSummary(BaseModel):
    """Privacy-safe applicant summary for property owner review (no sensitive docs or PII)."""

    tenant_id: str
    full_name: str
    verification_status: str
    member_since: datetime


class VisitSlotPublic(BaseModel):
    slot_id: str
    start_datetime: datetime
    end_datetime: datetime
    duration_minutes: int
    display_timezone: str = "Asia/Kolkata"
    ist_label: str
    notes: Optional[str] = None
    status: VisitSlotStatus
    proposed_at: datetime


class VisitDetailsPublic(BaseModel):
    status: VisitOverallStatus
    confirmed_slot_id: Optional[str] = None
    start_datetime: Optional[datetime] = None
    end_datetime: Optional[datetime] = None
    display_timezone: str = "Asia/Kolkata"
    ist_label: Optional[str] = None
    notes: Optional[str] = None
    confirmed_at: Optional[datetime] = None
    cancelled_at: Optional[datetime] = None
    cancelled_by_role: Optional[str] = None
    cancellation_reason: Optional[str] = None
    completed_at: Optional[datetime] = None
    completion_notes: Optional[str] = None


class ApplicationHistoryEntryPublic(BaseModel):
    event_id: str
    event_type: str
    from_status: Optional[str] = None
    to_status: str
    actor_role: str
    summary: str
    metadata: Dict[str, Any] = Field(default_factory=dict)
    timestamp: datetime


class ApplicationPublicResponse(BaseModel):
    application_id: str
    property_id: str
    tenant_id: str
    status: ApplicationStatus
    is_active: bool
    application_message: str
    proposed_move_in_date: Optional[str] = None
    preferred_visit_slots: List[str] = Field(default_factory=list)
    property_summary: ApplicationPropertySummary
    applicant_summary: ApplicationApplicantSummary
    visit_slots: List[VisitSlotPublic] = Field(default_factory=list)
    visit_details: VisitDetailsPublic
    review_notes: Optional[str] = None
    decline_reason: Optional[str] = None
    withdrawal_reason: Optional[str] = None
    history: List[ApplicationHistoryEntryPublic] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class ApplicationStatsResponse(BaseModel):
    total: int
    active: int
    submitted: int
    under_review: int
    visit_proposed: int
    visit_confirmed: int
    visit_cancelled: int
    completed: int
    declined: int
    withdrawn: int


class ApplicationListResponse(BaseModel):
    stats: ApplicationStatsResponse
    items: List[ApplicationPublicResponse]


class ApplicationNotificationPublic(BaseModel):
    notification_id: str
    application_id: Optional[str] = None
    property_id: str
    conversation_id: Optional[str] = None
    event_type: str
    title: str
    message: str
    read: bool
    read_at: Optional[datetime] = None
    email_delivery_status: str = "not_configured"
    created_at: datetime


class NotificationListResponse(BaseModel):
    unread_count: int
    items: List[ApplicationNotificationPublic]

