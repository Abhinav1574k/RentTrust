"""MongoDB verification, document metadata, property verification, and notification builders."""

from datetime import datetime, timezone
from typing import Any, Dict, Literal, Optional
import uuid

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
AllVerificationType = Literal["tenant_identity", "owner_identity", "property_evidence"]


def build_verification_document(
    *,
    user_id: str,
    verification_type: UserVerificationType,
    submitted_information: Dict[str, Any],
) -> Dict[str, Any]:
    """Create a new user verification record in draft status."""
    now = datetime.now(timezone.utc)
    return {
        "verification_id": str(uuid.uuid4()),
        "user_id": user_id,
        "verification_type": verification_type,
        "status": "draft",
        "submitted_information": submitted_information,
        "document_ids": [],
        "consent_accepted": False,
        "consent_timestamp": None,
        "version": 0,
        "submission_history": [],
        "review_history": [],
        "submitted_at": None,
        "reviewed_at": None,
        "reviewer_id": None,
        "review_notes": None,
        "rejection_reason": None,
        "requested_additional_information": None,
        "created_at": now,
        "updated_at": now,
    }


def build_document_metadata_record(
    *,
    verification_id: str,
    user_id: str,
    document_type: str,
    original_filename: str,
    storage_identifier: str,
    storage_backend: str,
    mime_type: str,
    file_size: int,
) -> Dict[str, Any]:
    """Create a document metadata record (raw bytes are never stored in MongoDB)."""
    now = datetime.now(timezone.utc)
    return {
        "document_id": str(uuid.uuid4()),
        "verification_id": verification_id,
        "user_id": user_id,
        "document_type": document_type,
        "original_filename": original_filename,
        "storage_identifier": storage_identifier,
        "storage_backend": storage_backend,
        "upload_timestamp": now,
        "mime_type": mime_type,
        "file_size": file_size,
        "upload_status": "stored_private",
    }


def build_property_verification_record(
    *,
    owner_user_id: str,
    property_id: Optional[str],
    property_details: Dict[str, Any],
    authority_claim: Dict[str, Any],
) -> Dict[str, Any]:
    """Foundation record for property-specific verification (used with Phase 4 listings)."""
    now = datetime.now(timezone.utc)
    return {
        "property_verification_id": str(uuid.uuid4()),
        "property_id": property_id,
        "owner_user_id": owner_user_id,
        "verification_type": "property_evidence",
        "status": "draft",
        "property_details": property_details,
        "authority_claim": authority_claim,
        "document_ids": [],
        "version": 0,
        "submission_history": [],
        "review_history": [],
        "submitted_at": None,
        "reviewed_at": None,
        "reviewer_id": None,
        "review_notes": None,
        "rejection_reason": None,
        "requested_additional_information": None,
        "created_at": now,
        "updated_at": now,
    }


def build_verification_notification(
    *,
    user_id: str,
    verification_id: str,
    event_type: str,
    title: str,
    message: str,
) -> Dict[str, Any]:
    """Create an in-app verification notification record."""
    return {
        "notification_id": str(uuid.uuid4()),
        "user_id": user_id,
        "verification_id": verification_id,
        "event_type": event_type,
        "title": title,
        "message": message,
        "read": False,
        "email_delivery_status": "not_configured",
        "created_at": datetime.now(timezone.utc),
    }

