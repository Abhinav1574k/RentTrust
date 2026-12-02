"""Durable server-side administrative audit logging and paginated query service."""

from datetime import datetime, timezone
import math
import re
from typing import Any, Dict, List, Optional
import uuid

from fastapi import HTTPException, status

from app.database import mongodb
from app.schemas.admin import AuditLogEntryPublic, AuditLogListResponse
from app.schemas.user import UserPublicResponse

_SENSITIVE_METADATA_KEYS = {
    "password",
    "password_hash",
    "token",
    "jwt",
    "jti",
    "email",
    "phone_number",
    "aadhaar",
    "document_content",
    "storage_identifier",
}


def _sanitize_metadata(raw: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    if not raw:
        return {}
    safe: Dict[str, Any] = {}
    for k, v in raw.items():
        if str(k).lower() in _SENSITIVE_METADATA_KEYS:
            continue
        safe[str(k)] = v
    return safe


async def record_audit_event(
    *,
    actor: UserPublicResponse,
    action_type: str,
    target_type: str,
    target_id: str,
    reason_or_summary: str,
    metadata: Optional[Dict[str, Any]] = None,
) -> AuditLogEntryPublic:
    """Persist an immutable server-side administrative audit log entry.

    Raises HTTP 500 if audit persistence fails so administrative operations never
    succeed silently without an audit trail.
    """
    now = datetime.now(timezone.utc)
    doc: Dict[str, Any] = {
        "event_id": str(uuid.uuid4()),
        "actor_id": actor.user_id,
        "actor_role": actor.role,
        "actor_name": actor.full_name,
        "action_type": action_type,
        "target_type": target_type,
        "target_id": target_id,
        "reason_or_summary": reason_or_summary.strip(),
        "metadata": _sanitize_metadata(metadata),
        "timestamp": now,
    }

    try:
        audit_logs = mongodb.get_collection("admin_audit_logs")
        await audit_logs.insert_one(doc)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to persist administrative audit log record.",
        ) from exc

    return AuditLogEntryPublic(
        event_id=doc["event_id"],
        actor_id=doc["actor_id"],
        actor_role=doc["actor_role"],
        actor_name=doc["actor_name"],
        action_type=doc["action_type"],
        target_type=doc["target_type"],
        target_id=doc["target_id"],
        reason_or_summary=doc["reason_or_summary"],
        metadata=doc["metadata"],
        timestamp=doc["timestamp"],
    )


async def list_audit_logs(
    *,
    action_type: Optional[str] = None,
    target_type: Optional[str] = None,
    q: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
) -> AuditLogListResponse:
    """List paginated administrative audit log entries with optional filters."""
    query: Dict[str, Any] = {}
    if action_type:
        query["action_type"] = action_type.strip()
    if target_type:
        query["target_type"] = target_type.strip()
    if q and q.strip():
        regex = {"$regex": re.escape(q.strip()[:80]), "$options": "i"}
        query["$or"] = [
            {"target_id": regex},
            {"actor_name": regex},
            {"reason_or_summary": regex},
            {"action_type": regex},
        ]

    audit_logs = mongodb.get_collection("admin_audit_logs")
    total = await audit_logs.count_documents(query)
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    skip = (page - 1) * page_size

    docs = (
        await audit_logs.find(query)
        .sort("timestamp", -1)
        .skip(skip)
        .limit(page_size)
        .to_list(length=page_size)
    )

    items: List[AuditLogEntryPublic] = [
        AuditLogEntryPublic(
            event_id=d["event_id"],
            actor_id=d["actor_id"],
            actor_role=d["actor_role"],
            actor_name=d["actor_name"],
            action_type=d["action_type"],
            target_type=d["target_type"],
            target_id=d["target_id"],
            reason_or_summary=d["reason_or_summary"],
            metadata=d.get("metadata") or {},
            timestamp=d["timestamp"],
        )
        for d in docs
    ]
    return AuditLogListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )

