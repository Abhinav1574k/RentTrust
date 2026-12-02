"""Reports, complaints, and administrative resolution workflow service."""

from collections import defaultdict, deque
from datetime import datetime, timezone
import math
import time
from typing import Any, Deque, Dict, List, Optional

from fastapi import HTTPException, status
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.database import mongodb
from app.models.report import build_report_document, build_report_history_entry
from app.schemas.report import (
    ACTIVE_REPORT_STATUSES,
    AdminReportListResponse,
    AdminReportPublicResponse,
    AdminReportUpdateRequest,
    ReportCreateRequest,
    ReportHistoryEntryPublic,
    ReportInternalNotePublic,
    TERMINAL_REPORT_STATUSES,
    UserReportListResponse,
    UserReportPublicResponse,
)
from app.schemas.user import UserPublicResponse
from app.services.audit_service import record_audit_event
from app.services.notification_service import record_admin_notification

# Reporter abuse protection: max 5 reports per 10 minutes per user
_report_rate_buckets: Dict[str, Deque[float]] = defaultdict(deque)


def _check_report_rate_limit(user_id: str, max_count: int = 5, window_seconds: float = 600.0) -> None:
    now = time.monotonic()
    bucket = _report_rate_buckets[user_id]
    cutoff = now - window_seconds
    while bucket and bucket[0] < cutoff:
        bucket.popleft()
    if len(bucket) >= max_count:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many reports submitted recently. Please wait before submitting another.",
        )
    bucket.append(now)


def _default_priority_for_category(category: str) -> str:
    if category in {"suspected_fraud", "suspicious_listing"}:
        return "high"
    if category in {"messaging_abuse", "inappropriate_behavior", "misleading_information"}:
        return "medium"
    return "low"


def _to_user_report(doc: Dict[str, Any]) -> UserReportPublicResponse:
    """Project reporter-safe response (excludes internal administrative notes & assignee PII)."""
    safe_history = [
        ReportHistoryEntryPublic(
            event_id=h["event_id"],
            action=h["action"],
            from_status=h.get("from_status"),
            to_status=h["to_status"],
            actor_role=h["actor_role"],
            summary=h["summary"],
            timestamp=h["timestamp"],
        )
        for h in doc.get("history", [])
        if h.get("action") != "internal_note_added"
    ]
    return UserReportPublicResponse(
        report_id=doc["report_id"],
        target_type=doc["target_type"],
        target_id=doc.get("target_id"),
        category=doc["category"],
        description=doc["description"],
        status=doc["status"],
        resolution_summary=doc.get("resolution_summary"),
        history=safe_history,
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


async def _to_admin_report(doc: Dict[str, Any]) -> AdminReportPublicResponse:
    users = mongodb.get_collection("users")
    properties = mongodb.get_collection("properties")

    reporter = await users.find_one({"user_id": doc["reporter_id"]}, {"full_name": 1})
    target_summary: Optional[str] = None
    if doc["target_type"] == "property" and doc.get("target_id"):
        p = await properties.find_one({"property_id": doc["target_id"]}, {"title": 1, "city": 1})
        if p:
            target_summary = f"{p['title']} ({p['city']})"
    elif doc["target_type"] == "user" and doc.get("target_id"):
        u = await users.find_one({"user_id": doc["target_id"]}, {"full_name": 1, "role": 1})
        if u:
            target_summary = f"{u['full_name']} ({u['role']})"
    elif doc["target_type"] == "conversation" and doc.get("target_id"):
        target_summary = f"Conversation {doc['target_id'][:8]}..."

    notes = [
        ReportInternalNotePublic(
            note_id=n["note_id"],
            admin_id=n["admin_id"],
            admin_name=n["admin_name"],
            note=n["note"],
            created_at=n["created_at"],
        )
        for n in doc.get("internal_notes", [])
    ]
    history = [
        ReportHistoryEntryPublic(
            event_id=h["event_id"],
            action=h["action"],
            from_status=h.get("from_status"),
            to_status=h["to_status"],
            actor_role=h["actor_role"],
            summary=h["summary"],
            timestamp=h["timestamp"],
        )
        for h in doc.get("history", [])
    ]

    return AdminReportPublicResponse(
        report_id=doc["report_id"],
        reporter_id=doc["reporter_id"],
        reporter_name=reporter["full_name"] if reporter else "User",
        reporter_role=doc.get("reporter_role", "tenant"),
        target_type=doc["target_type"],
        target_id=doc.get("target_id"),
        target_summary=target_summary,
        category=doc["category"],
        description=doc["description"],
        status=doc["status"],
        priority=doc["priority"],
        assigned_admin_id=doc.get("assigned_admin_id"),
        assigned_admin_name=doc.get("assigned_admin_name"),
        internal_notes=notes,
        resolution_summary=doc.get("resolution_summary"),
        history=history,
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


async def submit_user_report(
    *,
    current_user: UserPublicResponse,
    payload: ReportCreateRequest,
) -> UserReportPublicResponse:
    """Allow an authenticated tenant or owner to submit a structured platform/listing/user report."""
    if current_user.role not in {"tenant", "owner"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Tenant and Owner accounts submit platform reports here.",
        )

    _check_report_rate_limit(current_user.user_id)

    if payload.target_type == "property":
        prop = await mongodb.get_collection("properties").find_one(
            {"property_id": payload.target_id}, {"property_id": 1, "title": 1}
        )
        if prop is None:
            raise HTTPException(status_code=404, detail="Reported property listing not found.")
    elif payload.target_type == "user":
        if payload.target_id == current_user.user_id:
            raise HTTPException(status_code=400, detail="You cannot submit a report against yourself.")
        target_u = await mongodb.get_collection("users").find_one(
            {"user_id": payload.target_id}, {"user_id": 1}
        )
        if target_u is None:
            raise HTTPException(status_code=404, detail="Reported user account not found.")
    elif payload.target_type == "conversation":
        conv = await mongodb.get_collection("conversations").find_one(
            {"conversation_id": payload.target_id}, {"participant_ids": 1}
        )
        if conv is None or current_user.user_id not in conv.get("participant_ids", []):
            raise HTTPException(
                status_code=403,
                detail="You can only report conversations you participate in.",
            )

    reports = mongodb.get_collection("reports")
    if payload.target_id:
        existing_active = await reports.find_one(
            {
                "reporter_id": current_user.user_id,
                "target_type": payload.target_type,
                "target_id": payload.target_id,
                "is_active": True,
            },
            {"report_id": 1},
        )
        if existing_active is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You already have an open report for this item.",
            )

    doc = build_report_document(
        reporter_id=current_user.user_id,
        reporter_role=current_user.role,
        target_type=payload.target_type,
        target_id=payload.target_id,
        category=payload.category,
        description=payload.description,
        priority=_default_priority_for_category(payload.category),
    )

    try:
        await reports.insert_one(doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have an open report for this item.",
        ) from exc

    is_suspicious = payload.target_type == "property" and payload.category in {
        "suspicious_listing",
        "suspected_fraud",
    }
    await record_admin_notification(
        event_type="suspicious_listing_reported" if is_suspicious else "report_submitted",
        target_type="report",
        target_id=doc["report_id"],
        title="Suspicious Listing Reported" if is_suspicious else "New User Report Submitted",
        message=(
            f"A {current_user.role} submitted a {payload.category.replace('_', ' ')} report "
            f"(target: {payload.target_type})."
        ),
        dedup_window_minutes=2,
    )

    return _to_user_report(doc)


async def list_my_reports(current_user: UserPublicResponse) -> UserReportListResponse:
    if current_user.role not in {"tenant", "owner"}:
        raise HTTPException(status_code=403, detail="Only Tenant and Owner accounts have submitted reports.")
    reports = mongodb.get_collection("reports")
    docs = (
        await reports.find({"reporter_id": current_user.user_id})
        .sort("created_at", -1)
        .to_list(length=100)
    )
    items = [_to_user_report(d) for d in docs]
    return UserReportListResponse(items=items, total=len(items))


async def get_my_report_detail(
    *,
    report_id: str,
    current_user: UserPublicResponse,
) -> UserReportPublicResponse:
    reports = mongodb.get_collection("reports")
    doc = await reports.find_one({"report_id": report_id})
    if doc is None:
        raise HTTPException(status_code=404, detail="Report not found.")
    if doc["reporter_id"] != current_user.user_id:
        raise HTTPException(status_code=403, detail="You do not have access to this report.")
    return _to_user_report(doc)


async def list_admin_reports(
    *,
    category: Optional[str] = None,
    priority: Optional[str] = None,
    status_filter: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
) -> AdminReportListResponse:
    query: Dict[str, Any] = {}
    if category:
        query["category"] = category.strip()
    if priority:
        query["priority"] = priority.strip()
    if status_filter:
        query["status"] = status_filter.strip()

    reports = mongodb.get_collection("reports")
    total = await reports.count_documents(query)
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    skip = (page - 1) * page_size

    docs = (
        await reports.find(query)
        .sort("created_at", -1)
        .skip(skip)
        .limit(page_size)
        .to_list(length=page_size)
    )
    items = [await _to_admin_report(d) for d in docs]
    return AdminReportListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


async def get_admin_report_detail(report_id: str) -> AdminReportPublicResponse:
    reports = mongodb.get_collection("reports")
    doc = await reports.find_one({"report_id": report_id})
    if doc is None:
        raise HTTPException(status_code=404, detail="Report not found.")
    return await _to_admin_report(doc)


async def update_admin_report(
    *,
    report_id: str,
    admin: UserPublicResponse,
    payload: AdminReportUpdateRequest,
) -> AdminReportPublicResponse:
    reports = mongodb.get_collection("reports")
    doc = await reports.find_one({"report_id": report_id})
    if doc is None:
        raise HTTPException(status_code=404, detail="Report not found.")

    current_status = doc["status"]
    now = datetime.now(timezone.utc)
    set_fields: Dict[str, Any] = {"updated_at": now}
    push_history: List[Dict[str, Any]] = []
    push_notes: List[Dict[str, Any]] = []
    audit_actions: List[tuple] = []

    if payload.assign_to_self:
        set_fields["assigned_admin_id"] = admin.user_id
        set_fields["assigned_admin_name"] = admin.full_name
        push_history.append(
            build_report_history_entry(
                action="report_assigned",
                from_status=current_status,
                to_status=current_status,
                actor_id=admin.user_id,
                actor_role="admin",
                summary=f"Assigned to administrator {admin.full_name}.",
                timestamp=now,
            )
        )
        audit_actions.append(
            ("report_assigned", f"Assigned report {report_id} to {admin.full_name}.")
        )

    if payload.priority and payload.priority != doc["priority"]:
        set_fields["priority"] = payload.priority
        audit_actions.append(
            ("report_priority_changed", f"Changed report priority from {doc['priority']} to {payload.priority}.")
        )

    if payload.internal_note:
        import uuid

        push_notes.append(
            {
                "note_id": str(uuid.uuid4()),
                "admin_id": admin.user_id,
                "admin_name": admin.full_name,
                "note": payload.internal_note,
                "created_at": now,
            }
        )
        push_history.append(
            build_report_history_entry(
                action="internal_note_added",
                from_status=current_status,
                to_status=current_status,
                actor_id=admin.user_id,
                actor_role="admin",
                summary="Administrator recorded internal investigation note.",
                timestamp=now,
            )
        )
        audit_actions.append(("report_note_added", f"Added internal administrative note to report {report_id}."))

    if payload.status and payload.status != current_status:
        if current_status in TERMINAL_REPORT_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Cannot modify status once report is already '{current_status}'.",
            )
        if payload.status in TERMINAL_REPORT_STATUSES:
            res_summary = (payload.resolution_summary or "").strip()
            if len(res_summary) < 5:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="A resolution or dismissal summary (min 5 chars) is required.",
                )
            set_fields["resolution_summary"] = res_summary
            set_fields["is_active"] = False
            action_name = "report_resolved" if payload.status == "resolved" else "report_dismissed"
            summary_msg = f"Report {payload.status}: {res_summary}"
        else:
            set_fields["is_active"] = True
            action_name = "report_status_updated"
            summary_msg = f"Report status updated from {current_status} to {payload.status}."

        set_fields["status"] = payload.status
        push_history.append(
            build_report_history_entry(
                action=action_name,
                from_status=current_status,
                to_status=payload.status,
                actor_id=admin.user_id,
                actor_role="admin",
                summary=summary_msg,
                timestamp=now,
            )
        )
        audit_actions.append((action_name, summary_msg))

    if len(set_fields) == 1 and not push_notes and not push_history:
        return await _to_admin_report(doc)

    update_doc: Dict[str, Any] = {"$set": set_fields}
    push_spec: Dict[str, Any] = {}
    if push_history:
        push_spec["history"] = {"$each": push_history}
    if push_notes:
        push_spec["internal_notes"] = {"$each": push_notes}
    if push_spec:
        update_doc["$push"] = push_spec

    updated = await reports.find_one_and_update(
        {"report_id": report_id, "status": current_status},
        update_doc,
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise HTTPException(status_code=409, detail="Report changed concurrently. Please refresh.")

    try:
        for act_type, act_summary in audit_actions:
            await record_audit_event(
                actor=admin,
                action_type=act_type,
                target_type="report",
                target_id=report_id,
                reason_or_summary=act_summary,
                metadata={"report_target_type": doc["target_type"], "report_target_id": doc.get("target_id")},
            )
    except Exception:
        await reports.update_one(
            {"report_id": report_id},
            {
                "$set": {
                    "status": current_status,
                    "is_active": doc.get("is_active", True),
                    "priority": doc.get("priority", "medium"),
                    "assigned_admin_id": doc.get("assigned_admin_id"),
                    "assigned_admin_name": doc.get("assigned_admin_name"),
                    "resolution_summary": doc.get("resolution_summary"),
                    "internal_notes": doc.get("internal_notes", []),
                    "history": doc.get("history", []),
                }
            },
        )
        raise

    return await _to_admin_report(updated)

