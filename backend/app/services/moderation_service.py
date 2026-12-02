"""Administrative property moderation service preserving verification rules, applications, and chat history."""

from datetime import datetime, timezone
import math
import re
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, status
from pymongo import ReturnDocument

from app.database import mongodb
from app.schemas.admin import (
    AdminPropertyModerationItem,
    AdminPropertyModerationListResponse,
    PropertyModerationActionRequest,
    PropertyModerationHistoryEntry,
)
from app.schemas.user import UserPublicResponse
from app.services.audit_service import record_audit_event
from app.services.notification_service import (
    record_admin_notification,
    record_application_notification,
)
from app.services.property_service import _get_owner_and_property_verification_statuses


async def _hydrate_moderation_item(doc: Dict[str, Any]) -> AdminPropertyModerationItem:
    users = mongodb.get_collection("users")
    reports = mongodb.get_collection("reports")

    pid = doc["property_id"]
    owner = await users.find_one({"user_id": doc["owner_id"]}, {"full_name": 1})
    _, owner_ver_status, prop_ver_status = await _get_owner_and_property_verification_statuses(
        doc["owner_id"], doc.get("property_verification_id")
    )

    open_reports = await reports.count_documents(
        {"target_type": "property", "target_id": pid, "is_active": True}
    )
    total_reports = await reports.count_documents({"target_type": "property", "target_id": pid})

    history = [
        PropertyModerationHistoryEntry(
            action=h["action"],
            reason=h["reason"],
            actor_id=h["actor_id"],
            actor_name=h.get("actor_name", "Administrator"),
            timestamp=h["timestamp"],
        )
        for h in doc.get("moderation_history", [])
    ]

    return AdminPropertyModerationItem(
        property_id=pid,
        title=doc["title"],
        property_type=doc["property_type"],
        locality=doc["locality"],
        city=doc["city"],
        state=doc["state"],
        rent_amount=int(doc["rent_amount"]),
        owner_id=doc["owner_id"],
        owner_name=owner["full_name"] if owner else "Owner",
        listing_status=doc.get("listing_status", "draft"),
        publication_status=doc.get("publication_status", "unpublished"),
        moderation_status=doc.get("moderation_status", "clear"),
        moderation_reason=doc.get("moderation_reason"),
        owner_verification_status=owner_ver_status,
        property_verification_status=prop_ver_status,
        open_report_count=open_reports,
        total_report_count=total_reports,
        moderation_history=history,
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


async def list_properties_for_moderation(
    *,
    q: Optional[str] = None,
    listing_status: Optional[str] = None,
    moderation_status: Optional[str] = None,
    reported_only: bool = False,
    page: int = 1,
    page_size: int = 20,
) -> AdminPropertyModerationListResponse:
    """List property listings across publication/moderation states with report indicators."""
    query: Dict[str, Any] = {}
    if listing_status:
        query["listing_status"] = listing_status.strip()
    if moderation_status == "moderated":
        query["moderation_status"] = {"$in": ["hidden", "suspended"]}
    elif moderation_status == "clear":
        query["moderation_status"] = {"$nin": ["hidden", "suspended"]}
    elif moderation_status in {"hidden", "suspended", "clear"}:
        query["moderation_status"] = moderation_status

    if reported_only:
        reports = mongodb.get_collection("reports")
        reported_pids = await reports.distinct(
            "target_id", {"target_type": "property", "target_id": {"$type": "string"}}
        )
        query["property_id"] = {"$in": reported_pids}

    if q and q.strip():
        regex = {"$regex": re.escape(q.strip()[:80]), "$options": "i"}
        query["$or"] = [
            {"title": regex},
            {"city": regex},
            {"locality": regex},
            {"property_id": regex},
        ]

    properties = mongodb.get_collection("properties")
    total = await properties.count_documents(query)
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    skip = (page - 1) * page_size

    docs = (
        await properties.find(query)
        .sort("updated_at", -1)
        .skip(skip)
        .limit(page_size)
        .to_list(length=page_size)
    )
    items = [await _hydrate_moderation_item(d) for d in docs]
    return AdminPropertyModerationListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


async def moderate_property_listing(
    *,
    property_id: str,
    admin: UserPublicResponse,
    payload: PropertyModerationActionRequest,
) -> AdminPropertyModerationItem:
    """Hide/suspend a property from public discovery or restore eligibility without deleting history."""
    properties = mongodb.get_collection("properties")
    doc = await properties.find_one({"property_id": property_id})
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Property listing not found.",
        )

    now = datetime.now(timezone.utc)
    current_mod = doc.get("moderation_status", "clear")
    prev_listing = doc.get("listing_status", "draft")
    prev_pub = doc.get("publication_status", "unpublished")
    prev_reason = doc.get("moderation_reason")

    if payload.action in {"hide", "suspend"}:
        target_mod = "hidden" if payload.action == "hide" else "suspended"
        if current_mod == target_mod:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Listing is already {target_mod}.",
            )
        new_listing_status = "inactive" if prev_listing != "archived" else "archived"
        new_pub_status = "blocked"
        audit_action = f"property_{target_mod}"
        history_action = target_mod
        notif_title = f"Property Listing {target_mod.title()}"
        notif_msg = f"Your listing '{doc['title']}' was {target_mod} by RentTrust moderation: {payload.reason}"
    else:
        # Restore returns property to unpublished/inactive so normal verification/publication rules apply!
        if current_mod not in {"hidden", "suspended"}:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Only hidden or suspended listings can be restored.",
            )
        target_mod = "clear"
        new_listing_status = "inactive" if prev_listing != "archived" else "archived"
        new_pub_status = "unpublished"
        audit_action = "property_restored"
        history_action = "restored"
        notif_title = "Property Listing Restored"
        notif_msg = (
            f"Moderation restriction lifted on '{doc['title']}'. "
            "You may reactivate/publish it from My Properties if verification requirements remain met."
        )

    history_entry = {
        "action": history_action,
        "reason": payload.reason,
        "actor_id": admin.user_id,
        "actor_name": admin.full_name,
        "timestamp": now,
    }

    updated = await properties.find_one_and_update(
        {"property_id": property_id},
        {
            "$set": {
                "moderation_status": target_mod,
                "moderation_reason": payload.reason if target_mod != "clear" else None,
                "listing_status": new_listing_status,
                "publication_status": new_pub_status,
                "updated_at": now,
            },
            "$push": {"moderation_history": history_entry},
        },
        return_document=ReturnDocument.AFTER,
    )

    try:
        await record_audit_event(
            actor=admin,
            action_type=audit_action,
            target_type="property",
            target_id=property_id,
            reason_or_summary=payload.reason,
            metadata={"previous_listing_status": prev_listing, "new_moderation_status": target_mod},
        )
    except Exception:
        await properties.update_one(
            {"property_id": property_id},
            {
                "$set": {
                    "moderation_status": current_mod,
                    "moderation_reason": prev_reason,
                    "listing_status": prev_listing,
                    "publication_status": prev_pub,
                    "moderation_history": doc.get("moderation_history", []),
                }
            },
        )
        raise

    await record_application_notification(
        user_id=doc["owner_id"],
        application_id=None,
        property_id=property_id,
        event_type="property_moderated",
        title=notif_title,
        message=notif_msg,
    )
    await record_admin_notification(
        event_type=audit_action,
        target_type="property",
        target_id=property_id,
        title=f"Moderation Action: {doc['title']}",
        message=f"{admin.full_name} {history_action} listing '{doc['title']}': {payload.reason}",
        dedup_window_minutes=0,
    )

    return await _hydrate_moderation_item(updated)

