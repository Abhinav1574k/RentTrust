"""MongoDB document builders for reports/complaints and admin notifications."""

from datetime import datetime, timezone
from typing import Any, Dict, Optional
import uuid


def build_report_history_entry(
    *,
    action: str,
    from_status: Optional[str],
    to_status: str,
    actor_id: str,
    actor_role: str,
    summary: str,
    timestamp: Optional[datetime] = None,
) -> Dict[str, Any]:
    return {
        "event_id": str(uuid.uuid4()),
        "action": action,
        "from_status": from_status,
        "to_status": to_status,
        "actor_id": actor_id,
        "actor_role": actor_role,
        "summary": summary,
        "timestamp": timestamp or datetime.now(timezone.utc),
    }


def build_report_document(
    *,
    reporter_id: str,
    reporter_role: str,
    target_type: str,
    target_id: Optional[str],
    category: str,
    description: str,
    priority: str,
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    return {
        "report_id": str(uuid.uuid4()),
        "reporter_id": reporter_id,
        "reporter_role": reporter_role,
        "target_type": target_type,
        "target_id": target_id,
        "category": category,
        "description": description,
        "status": "open",
        "is_active": True,
        "priority": priority,
        "assigned_admin_id": None,
        "assigned_admin_name": None,
        "internal_notes": [],
        "resolution_summary": None,
        "history": [
            build_report_history_entry(
                action="report_submitted",
                from_status=None,
                to_status="open",
                actor_id=reporter_id,
                actor_role=reporter_role,
                summary=f"Submitted {category.replace('_', ' ')} report.",
                timestamp=now,
            )
        ],
        "created_at": now,
        "updated_at": now,
    }


def build_admin_notification_document(
    *,
    event_type: str,
    target_type: str,
    target_id: str,
    title: str,
    message: str,
) -> Dict[str, Any]:
    return {
        "notification_id": str(uuid.uuid4()),
        "event_type": event_type,
        "target_type": target_type,
        "target_id": target_id,
        "title": title,
        "message": message,
        "read_by": [],
        "created_at": datetime.now(timezone.utc),
    }

