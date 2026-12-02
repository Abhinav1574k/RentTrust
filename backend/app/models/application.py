"""MongoDB document builders for rental applications, visit scheduling, and notifications."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import uuid


def build_history_entry(
    *,
    event_type: str,
    from_status: Optional[str],
    to_status: str,
    actor_id: str,
    actor_role: str,
    summary: str,
    metadata: Optional[Dict[str, Any]] = None,
    timestamp: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Create an immutable lifecycle audit trail entry."""
    return {
        "event_id": str(uuid.uuid4()),
        "event_type": event_type,
        "from_status": from_status,
        "to_status": to_status,
        "actor_id": actor_id,
        "actor_role": actor_role,
        "summary": summary,
        "metadata": metadata or {},
        "timestamp": timestamp or datetime.now(timezone.utc),
    }


def build_application_document(
    *,
    property_id: str,
    tenant_id: str,
    owner_id: str,
    application_message: str,
    proposed_move_in_date: Optional[str],
    preferred_visit_slots: List[str],
) -> Dict[str, Any]:
    """Build a new rental application document for MongoDB insertion."""
    now = datetime.now(timezone.utc)
    application_id = str(uuid.uuid4())
    return {
        "application_id": application_id,
        "property_id": property_id,
        "tenant_id": tenant_id,
        "owner_id": owner_id,
        "application_message": application_message,
        "proposed_move_in_date": proposed_move_in_date,
        "preferred_visit_slots": preferred_visit_slots,
        "status": "submitted",
        "is_active": True,
        "visit_slots": [],
        "visit_details": {
            "status": "none",
            "confirmed_slot_id": None,
            "start_datetime": None,
            "end_datetime": None,
            "display_timezone": "Asia/Kolkata",
            "notes": None,
            "confirmed_at": None,
            "confirmed_by": None,
            "cancelled_at": None,
            "cancelled_by": None,
            "cancelled_by_role": None,
            "cancellation_reason": None,
            "completed_at": None,
            "completed_by": None,
            "completion_notes": None,
        },
        "review_notes": None,
        "decline_reason": None,
        "withdrawal_reason": None,
        "history": [
            build_history_entry(
                event_type="application_submitted",
                from_status=None,
                to_status="submitted",
                actor_id=tenant_id,
                actor_role="tenant",
                summary="Tenant submitted rental application.",
                timestamp=now,
            )
        ],
        "created_at": now,
        "updated_at": now,
    }


def build_visit_slot_record(
    *,
    start_datetime: datetime,
    end_datetime: datetime,
    duration_minutes: int,
    notes: Optional[str],
    proposed_by: str,
    proposed_at: datetime,
) -> Dict[str, Any]:
    """Create a structured UTC-stored visit slot proposal record."""
    return {
        "slot_id": str(uuid.uuid4()),
        "start_datetime": start_datetime,
        "end_datetime": end_datetime,
        "duration_minutes": duration_minutes,
        "display_timezone": "Asia/Kolkata",
        "notes": notes,
        "status": "proposed",
        "proposed_by": proposed_by,
        "proposed_at": proposed_at,
    }


def build_application_notification_document(
    *,
    user_id: str,
    application_id: Optional[str],
    property_id: str,
    event_type: str,
    title: str,
    message: str,
    conversation_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Create an in-app notification document for application, visit, or message events."""
    return {
        "notification_id": str(uuid.uuid4()),
        "user_id": user_id,
        "application_id": application_id,
        "property_id": property_id,
        "conversation_id": conversation_id,
        "event_type": event_type,
        "title": title,
        "message": message,
        "read": False,
        "read_at": None,
        "email_delivery_status": "not_configured",
        "created_at": datetime.now(timezone.utc),
    }

