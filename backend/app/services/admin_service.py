"""Administrative dashboard aggregations, privacy-safe user management, and verification oversight."""

import asyncio
from datetime import datetime, timezone
import math
import re
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, status
from pymongo import ReturnDocument

from app.database import mongodb
from app.schemas.admin import (
    AdminDashboardStatsResponse,
    AdminUserItem,
    AdminUserListResponse,
    AdminVerificationOverviewResponse,
    UserRestrictionActionRequest,
    UserRestrictionHistoryEntry,
    VerificationQueueCounts,
)
from app.schemas.user import UserPublicResponse
from app.services.audit_service import list_audit_logs, record_audit_event
from app.services.verification_service import (
    list_property_verifications_for_review,
    list_verifications_for_review,
)
from app.services.ws_manager import ws_manager


def _mask_email(email: str) -> str:
    if "@" not in email:
        return "***"
    local, domain = email.split("@", 1)
    if len(local) <= 2:
        masked_local = local[0] + "***"
    else:
        masked_local = local[:2] + "***"
    return f"{masked_local}@{domain}"


async def get_admin_dashboard_stats() -> AdminDashboardStatsResponse:
    """Compute real-time platform statistics using indexed MongoDB counts (no full collection loads)."""
    users = mongodb.get_collection("users")
    properties = mongodb.get_collection("properties")
    verifications = mongodb.get_collection("verifications")
    prop_vers = mongodb.get_collection("property_verifications")
    reports = mongodb.get_collection("reports")

    pending_statuses = ["submitted", "under_review", "additional_information_required"]

    (
        total_tenants,
        total_owners,
        total_active_accounts,
        total_suspended_accounts,
        total_properties,
        published_properties,
        moderated_properties,
        pending_tenant_ver,
        pending_owner_ver,
        pending_prop_ver,
        approved_user_ver,
        approved_prop_ver,
        rejected_user_ver,
        rejected_prop_ver,
        open_reports,
        total_reports,
        recent_audit,
    ) = await asyncio.gather(
        users.count_documents({"role": "tenant"}),
        users.count_documents({"role": "owner"}),
        users.count_documents({"role": {"$in": ["tenant", "owner"]}, "account_status": "active"}),
        users.count_documents(
            {"role": {"$in": ["tenant", "owner"]}, "account_status": {"$ne": "active"}}
        ),
        properties.count_documents({"listing_status": {"$ne": "archived"}}),
        properties.count_documents(
            {
                "listing_status": "published",
                "publication_status": "published",
                "moderation_status": {"$nin": ["hidden", "suspended"]},
            }
        ),
        properties.count_documents({"moderation_status": {"$in": ["hidden", "suspended"]}}),
        verifications.count_documents(
            {"verification_type": "tenant_identity", "status": {"$in": pending_statuses}}
        ),
        verifications.count_documents(
            {"verification_type": "owner_identity", "status": {"$in": pending_statuses}}
        ),
        prop_vers.count_documents({"status": {"$in": pending_statuses}}),
        verifications.count_documents({"status": "approved"}),
        prop_vers.count_documents({"status": "approved"}),
        verifications.count_documents({"status": "rejected"}),
        prop_vers.count_documents({"status": "rejected"}),
        reports.count_documents({"is_active": True}),
        reports.count_documents({}),
        list_audit_logs(page=1, page_size=8),
    )

    unpublished_properties = max(0, total_properties - published_properties)

    return AdminDashboardStatsResponse(
        total_tenants=total_tenants,
        total_owners=total_owners,
        total_active_accounts=total_active_accounts,
        total_suspended_accounts=total_suspended_accounts,
        total_properties=total_properties,
        published_properties=published_properties,
        unpublished_properties=unpublished_properties,
        moderated_properties=moderated_properties,
        pending_tenant_verifications=pending_tenant_ver,
        pending_owner_verifications=pending_owner_ver,
        pending_property_verifications=pending_prop_ver,
        approved_verifications=approved_user_ver + approved_prop_ver,
        rejected_verifications=rejected_user_ver + rejected_prop_ver,
        open_reports=open_reports,
        total_reports=total_reports,
        recent_audit_logs=recent_audit.items,
    )


async def _hydrate_admin_user_item(doc: Dict[str, Any]) -> AdminUserItem:
    properties = mongodb.get_collection("properties")
    applications = mongodb.get_collection("applications")

    uid = doc["user_id"]
    role = doc["role"]
    prop_count = (
        await properties.count_documents({"owner_id": uid, "listing_status": {"$ne": "archived"}})
        if role == "owner"
        else 0
    )
    app_count = (
        await applications.count_documents({"tenant_id": uid})
        if role == "tenant"
        else 0
    )

    history = [
        UserRestrictionHistoryEntry(
            action=h["action"],
            reason=h["reason"],
            actor_id=h["actor_id"],
            actor_name=h.get("actor_name", "Administrator"),
            timestamp=h["timestamp"],
        )
        for h in doc.get("restriction_history", [])
    ]

    return AdminUserItem(
        user_id=uid,
        full_name=doc["full_name"],
        masked_email=_mask_email(doc.get("email", "")),
        role=role,
        account_status=doc.get("account_status", "active"),
        verification_status=doc.get("verification_status", "not_submitted"),
        restriction_reason=doc.get("restriction_reason"),
        restriction_history=history,
        property_count=prop_count,
        application_count=app_count,
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


async def list_managed_users(
    *,
    q: Optional[str] = None,
    role: Optional[str] = None,
    account_status: Optional[str] = None,
    registered_after: Optional[datetime] = None,
    page: int = 1,
    page_size: int = 20,
) -> AdminUserListResponse:
    """List and search platform tenants and owners with privacy-minimized fields."""
    query: Dict[str, Any] = {"role": {"$in": ["tenant", "owner"]}}
    if role in {"tenant", "owner"}:
        query["role"] = role
    if account_status in {"active", "suspended", "restricted", "inactive"}:
        query["account_status"] = account_status
    if registered_after is not None:
        query["created_at"] = {"$gte": registered_after}
    if q and q.strip():
        regex = {"$regex": re.escape(q.strip()[:80]), "$options": "i"}
        query["$or"] = [{"full_name": regex}, {"user_id": regex}]

    users = mongodb.get_collection("users")
    total = await users.count_documents(query)
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    skip = (page - 1) * page_size

    docs = (
        await users.find(
            query,
            {
                "password_hash": 0,
                "phone_number": 0,
            },
        )
        .sort("created_at", -1)
        .skip(skip)
        .limit(page_size)
        .to_list(length=page_size)
    )

    items = [await _hydrate_admin_user_item(d) for d in docs]
    return AdminUserListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


async def get_managed_user_detail(user_id: str) -> AdminUserItem:
    users = mongodb.get_collection("users")
    doc = await users.find_one(
        {"user_id": user_id},
        {"password_hash": 0, "phone_number": 0},
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found.",
        )
    return await _hydrate_admin_user_item(doc)


async def _disconnect_user_websockets(user_id: str) -> None:
    sockets = list(ws_manager._user_sockets.get(user_id, ()))
    for ws in sockets:
        try:
            await ws.close(code=4403)
        except Exception:
            pass
        ws_manager.disconnect(ws)


async def restrict_user_account(
    *,
    target_user_id: str,
    admin: UserPublicResponse,
    payload: UserRestrictionActionRequest,
) -> AdminUserItem:
    """Suspend/restrict a tenant or owner account, invalidate existing tokens, and log audit."""
    if target_user_id == admin.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrators cannot suspend or restrict their own account.",
        )

    users = mongodb.get_collection("users")
    target = await users.find_one({"user_id": target_user_id})
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User account not found.")

    if target["role"] in {"admin", "reviewer"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot modify staff/administrative roles through user management.",
        )

    if target.get("account_status") == "suspended":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User account is already suspended.",
        )

    now = datetime.now(timezone.utc)
    history_entry = {
        "action": "restricted",
        "reason": payload.reason,
        "actor_id": admin.user_id,
        "actor_name": admin.full_name,
        "timestamp": now,
    }

    prev_status = target.get("account_status", "active")
    prev_reason = target.get("restriction_reason")
    prev_invalid = target.get("tokens_invalid_before")
    prev_token_ver = int(target.get("token_version", 0))
    prev_history = target.get("restriction_history", [])

    updated = await users.find_one_and_update(
        {"user_id": target_user_id, "role": {"$in": ["tenant", "owner"]}},
        {
            "$set": {
                "account_status": "suspended",
                "restriction_reason": payload.reason,
                "tokens_invalid_before": now,
                "updated_at": now,
            },
            "$inc": {"token_version": 1},
            "$push": {"restriction_history": history_entry},
        },
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User account not found.")

    try:
        await record_audit_event(
            actor=admin,
            action_type="user_suspended",
            target_type="user",
            target_id=target_user_id,
            reason_or_summary=payload.reason,
            metadata={"target_role": target["role"], "previous_status": prev_status},
        )
    except Exception:
        # Roll back all fields cleanly if required audit log fails to persist
        await users.update_one(
            {"user_id": target_user_id},
            {
                "$set": {
                    "account_status": prev_status,
                    "restriction_reason": prev_reason,
                    "tokens_invalid_before": prev_invalid,
                    "token_version": prev_token_ver,
                    "restriction_history": prev_history,
                }
            },
        )
        raise

    await _disconnect_user_websockets(target_user_id)
    return await _hydrate_admin_user_item(updated)


async def reactivate_user_account(
    *,
    target_user_id: str,
    admin: UserPublicResponse,
    payload: UserRestrictionActionRequest,
) -> AdminUserItem:
    """Reactivate a previously restricted/suspended tenant or owner account and log audit."""
    if target_user_id == admin.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrators cannot modify their own account status.",
        )

    users = mongodb.get_collection("users")
    target = await users.find_one({"user_id": target_user_id})
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User account not found.")

    if target["role"] in {"admin", "reviewer"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot modify staff/administrative roles through user management.",
        )

    if target.get("account_status") == "active":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User account is already active.",
        )

    now = datetime.now(timezone.utc)
    history_entry = {
        "action": "reactivated",
        "reason": payload.reason,
        "actor_id": admin.user_id,
        "actor_name": admin.full_name,
        "timestamp": now,
    }
    prev_status = target.get("account_status", "suspended")
    prev_reason = target.get("restriction_reason")
    prev_history = target.get("restriction_history", [])

    updated = await users.find_one_and_update(
        {"user_id": target_user_id, "role": {"$in": ["tenant", "owner"]}},
        {
            "$set": {
                "account_status": "active",
                "restriction_reason": None,
                "updated_at": now,
            },
            "$push": {"restriction_history": history_entry},
        },
        return_document=ReturnDocument.AFTER,
    )

    try:
        await record_audit_event(
            actor=admin,
            action_type="user_reactivated",
            target_type="user",
            target_id=target_user_id,
            reason_or_summary=payload.reason,
            metadata={"target_role": target["role"], "previous_status": prev_status},
        )
    except Exception:
        await users.update_one(
            {"user_id": target_user_id},
            {
                "$set": {
                    "account_status": prev_status,
                    "restriction_reason": prev_reason,
                    "restriction_history": prev_history,
                }
            },
        )
        raise

    return await _hydrate_admin_user_item(updated)


async def get_verification_oversight_summary(
    *,
    verification_type: Optional[str] = None,
    status_filter: Optional[str] = None,
    q: Optional[str] = None,
) -> AdminVerificationOverviewResponse:
    """Unified administrative verification overview reusing Phase 3 services (no auto-approval)."""
    verifications = mongodb.get_collection("verifications")
    prop_vers = mongodb.get_collection("property_verifications")
    pending_statuses = ["submitted", "under_review", "additional_information_required"]

    (
        pending_tenant,
        pending_owner,
        pending_property,
        app_u,
        app_p,
        rej_u,
        rej_p,
        add_u,
        add_p,
        user_items,
        prop_items,
    ) = await asyncio.gather(
        verifications.count_documents(
            {"verification_type": "tenant_identity", "status": {"$in": pending_statuses}}
        ),
        verifications.count_documents(
            {"verification_type": "owner_identity", "status": {"$in": pending_statuses}}
        ),
        prop_vers.count_documents({"status": {"$in": pending_statuses}}),
        verifications.count_documents({"status": "approved"}),
        prop_vers.count_documents({"status": "approved"}),
        verifications.count_documents({"status": "rejected"}),
        prop_vers.count_documents({"status": "rejected"}),
        verifications.count_documents({"status": "additional_information_required"}),
        prop_vers.count_documents({"status": "additional_information_required"}),
        list_verifications_for_review(
            verification_type=verification_type if verification_type != "property_evidence" else None,
            status_filter=status_filter,
        ),
        list_property_verifications_for_review(status_filter=status_filter),
    )

    # Filter out user or property list when filtering specifically by type
    if verification_type == "property_evidence":
        user_items = []
    elif verification_type in {"tenant_identity", "owner_identity"}:
        prop_items = []

    if q and q.strip():
        needle = q.strip().lower()
        user_items = [
            u
            for u in user_items
            if needle in u.verification_id.lower()
            or needle in u.user_id.lower()
            or needle in u.applicant_name.lower()
        ]
        prop_items = [
            p
            for p in prop_items
            if needle in p.property_verification_id.lower()
            or (p.property_id and needle in p.property_id.lower())
            or needle in str(p.property_details.get("property_title", "")).lower()
            or needle in str(p.property_details.get("city", "")).lower()
        ]

    # Mask applicant_email in unified admin overview to avoid unnecessary PII exposure
    safe_user_dicts = []
    for u in user_items:
        d = u.model_dump(mode="json")
        d["applicant_email"] = _mask_email(d.get("applicant_email", ""))
        safe_user_dicts.append(d)

    safe_prop_dicts = [p.model_dump(mode="json") for p in prop_items]

    return AdminVerificationOverviewResponse(
        counts=VerificationQueueCounts(
            pending_tenant=pending_tenant,
            pending_owner=pending_owner,
            pending_property=pending_property,
            approved_total=app_u + app_p,
            rejected_total=rej_u + rej_p,
            additional_info_total=add_u + add_p,
        ),
        user_verifications=safe_user_dicts,
        property_verifications=safe_prop_dicts,
    )

