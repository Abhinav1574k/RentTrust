"""Pydantic schemas for digital verification, document metadata, review workflow, and property foundation."""

from datetime import date, datetime
import re
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator

VerificationStatus = Literal[
    "not_started",
    "draft",
    "submitted",
    "under_review",
    "additional_information_required",
    "approved",
    "rejected",
]

UserVerificationType = Literal["tenant_identity", "owner_identity"]

PHONE_PATTERN = re.compile(r"^\+?[0-9\s\-()]{7,20}$")
FULL_AADHAAR_LIKE_PATTERN = re.compile(r"\b\d{4}[\s\-]?\d{4}[\s\-]?\d{4}\b")
LAST4_PATTERN = re.compile(r"^[A-Za-z0-9]{2,4}$")


def _reject_full_gov_id(value: Optional[str], field_label: str) -> Optional[str]:
    """Prevent accidental submission of 12-digit Aadhaar-like identifiers."""
    if value is None:
        return None
    cleaned = value.strip()
    if FULL_AADHAAR_LIKE_PATTERN.search(cleaned):
        raise ValueError(
            f"Do not enter full 12-digit Aadhaar or government ID numbers in {field_label}. "
            "Use only the last 4 characters where requested."
        )
    return cleaned


class CurrentAddressSchema(BaseModel):
    line1: str = Field(..., min_length=3, max_length=150)
    city: str = Field(..., min_length=2, max_length=80)
    state: str = Field(..., min_length=2, max_length=80)
    postal_code: str = Field(..., min_length=4, max_length=15)

    @field_validator("line1", "city", "state", "postal_code")
    @classmethod
    def sanitize(cls, value: str) -> str:
        return _reject_full_gov_id(value, "address") or ""


class TenantSubmittedInfoSchema(BaseModel):
    """Minimized personal, rental, and evidence context for tenant verification."""

    full_name: str = Field(..., min_length=2, max_length=100)
    date_of_birth: Optional[date] = None
    phone_number: str = Field(..., min_length=7, max_length=20)
    current_address: CurrentAddressSchema
    occupation_status: Literal[
        "salaried",
        "self_employed",
        "student",
        "freelancer",
        "other",
    ]
    monthly_income_band: Literal[
        "under_25k",
        "25k_to_50k",
        "50k_to_100k",
        "above_100k",
        "prefer_not_to_say",
    ]
    intended_occupants: int = Field(default=1, ge=1, le=12)
    preferred_move_in_window: str = Field(default="Flexible", min_length=2, max_length=60)
    emergency_contact_name: str = Field(..., min_length=2, max_length=100)
    emergency_contact_relation: str = Field(..., min_length=2, max_length=60)
    identity_evidence_type: Literal[
        "passport_masked",
        "drivers_license_masked",
        "voter_id_masked",
        "employer_or_student_id",
        "utility_bill_address_proof",
    ]
    document_reference_last4: Optional[str] = Field(default=None, max_length=4)

    @field_validator("phone_number")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        cleaned = value.strip()
        if not PHONE_PATTERN.match(cleaned):
            raise ValueError("Please provide a valid phone number.")
        return cleaned

    @field_validator("date_of_birth")
    @classmethod
    def validate_dob_adult(cls, value: Optional[date]) -> Optional[date]:
        if value is None:
            return None
        today = date.today()
        age = today.year - value.year - ((today.month, today.day) < (value.month, value.day))
        if age < 18 or age > 110:
            raise ValueError("Applicant must be at least 18 years old.")
        return value

    @field_validator("document_reference_last4")
    @classmethod
    def validate_last4(cls, value: Optional[str]) -> Optional[str]:
        if value is None or value.strip() == "":
            return None
        cleaned = value.strip().upper()
        if not LAST4_PATTERN.match(cleaned):
            raise ValueError("Provide only the last 2 to 4 alphanumeric characters of the reference.")
        return cleaned


class OwnerSubmittedInfoSchema(BaseModel):
    """Owner identity and authority-to-rent evidence context."""

    full_name: str = Field(..., min_length=2, max_length=100)
    phone_number: str = Field(..., min_length=7, max_length=20)
    owner_capacity: Literal["individual_owner", "co_owner", "authorized_representative"]
    correspondence_address: CurrentAddressSchema
    identity_evidence_type: Literal[
        "passport_masked",
        "drivers_license_masked",
        "voter_id_masked",
        "pan_masked",
    ]
    identity_reference_last4: Optional[str] = Field(default=None, max_length=4)
    authority_evidence_type: Literal[
        "title_deed_extract",
        "property_tax_receipt",
        "utility_bill_owner_name",
        "owner_authorization_letter",
    ]
    properties_count_estimate: int = Field(default=1, ge=1, le=50)
    authority_notes: Optional[str] = Field(default=None, max_length=500)

    @field_validator("phone_number")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        cleaned = value.strip()
        if not PHONE_PATTERN.match(cleaned):
            raise ValueError("Please provide a valid phone number.")
        return cleaned

    @field_validator("identity_reference_last4")
    @classmethod
    def validate_last4(cls, value: Optional[str]) -> Optional[str]:
        if value is None or value.strip() == "":
            return None
        cleaned = value.strip().upper()
        if not LAST4_PATTERN.match(cleaned):
            raise ValueError("Provide only the last 2 to 4 alphanumeric characters of the reference.")
        return cleaned

    @field_validator("authority_notes")
    @classmethod
    def sanitize_notes(cls, value: Optional[str]) -> Optional[str]:
        return _reject_full_gov_id(value, "authority notes")


class VerificationDraftUpdateRequest(BaseModel):
    """Payload for saving a verification draft (status cannot be supplied by client)."""

    submitted_information: Dict[str, Any]
    consent_accepted: bool = False


class VerificationSubmitRequest(BaseModel):
    """Explicit confirmation required to submit verification for review."""

    submitted_information: Optional[Dict[str, Any]] = None
    consent_accepted: bool = True


class DocumentMetadataPublic(BaseModel):
    """Safe document metadata exposed to authorized owner or reviewer (never internal storage paths)."""

    document_id: str
    verification_id: str
    document_type: str
    original_filename: str
    upload_timestamp: datetime
    mime_type: str
    file_size: int
    upload_status: str


class SubmissionHistoryEntry(BaseModel):
    version: int
    submitted_at: datetime
    document_count: int
    note: str


class ReviewHistoryEntry(BaseModel):
    action: Literal["under_review", "approved", "rejected", "additional_information_required"]
    reviewer_id: str
    reviewer_name: Optional[str] = None
    reviewed_at: datetime
    review_notes: Optional[str] = None
    reason_or_request: Optional[str] = None


class VerificationPublicResponse(BaseModel):
    """User verification status, metadata, documents, and audit timeline."""

    verification_id: str
    user_id: str
    verification_type: UserVerificationType
    status: VerificationStatus
    submitted_information: Dict[str, Any]
    documents: List[DocumentMetadataPublic]
    consent_accepted: bool
    consent_timestamp: Optional[datetime] = None
    version: int
    submission_history: List[SubmissionHistoryEntry]
    review_history: List[ReviewHistoryEntry]
    submitted_at: Optional[datetime] = None
    reviewed_at: Optional[datetime] = None
    reviewer_id: Optional[str] = None
    review_notes: Optional[str] = None
    rejection_reason: Optional[str] = None
    requested_additional_information: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class AdminVerificationSummaryItem(VerificationPublicResponse):
    """Extended view for reviewers including applicant name/email/role."""

    applicant_name: str
    applicant_email: str
    applicant_role: str


class VerificationReviewDecisionRequest(BaseModel):
    """Reviewer/Admin action payload."""

    action: Literal["start_review", "approve", "reject", "request_info"]
    review_notes: Optional[str] = Field(default=None, max_length=1000)
    rejection_reason: Optional[str] = Field(default=None, max_length=600)
    requested_additional_information: Optional[str] = Field(default=None, max_length=600)


class PropertyVerificationInitiateRequest(BaseModel):
    """Foundation request for property-specific verification (Phase 4 integration)."""

    property_id: Optional[str] = Field(default=None, max_length=80)
    property_title: str = Field(..., min_length=3, max_length=140)
    address_line1: str = Field(..., min_length=4, max_length=160)
    city: str = Field(..., min_length=2, max_length=80)
    state: str = Field(..., min_length=2, max_length=80)
    postal_code: str = Field(..., min_length=4, max_length=15)
    authority_basis: Literal[
        "sole_owner",
        "co_owner",
        "power_of_attorney",
        "authorized_manager",
    ]
    notes: Optional[str] = Field(default=None, max_length=500)


class PropertyVerificationPublicResponse(BaseModel):
    property_verification_id: str
    property_id: Optional[str] = None
    owner_user_id: str
    verification_type: Literal["property_evidence"]
    status: VerificationStatus
    property_details: Dict[str, Any]
    authority_claim: Dict[str, Any]
    documents: List[DocumentMetadataPublic]
    version: int
    submission_history: List[SubmissionHistoryEntry]
    review_history: List[ReviewHistoryEntry]
    submitted_at: Optional[datetime] = None
    reviewed_at: Optional[datetime] = None
    reviewer_id: Optional[str] = None
    review_notes: Optional[str] = None
    rejection_reason: Optional[str] = None
    requested_additional_information: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class VerificationNotificationResponse(BaseModel):
    notification_id: str
    verification_id: str
    event_type: str
    title: str
    message: str
    read: bool
    email_delivery_status: str
    created_at: datetime

