"""Rental applications, visit scheduling state machine, authorization, and lifecycle service."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException, status
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.config import get_settings
from app.database import mongodb
from app.models.application import (
    build_application_document,
    build_history_entry,
    build_visit_slot_record,
)
from app.schemas.application import (
    ApplicationApplicantSummary,
    ApplicationCreateRequest,
    ApplicationHistoryEntryPublic,
    ApplicationListResponse,
    ApplicationPropertySummary,
    ApplicationPublicResponse,
    ApplicationStatsResponse,
    REAPPLICABLE_STATUSES,
    VisitDetailsPublic,
    VisitProposeRequest,
    VisitSlotPublic,
    format_ist_window,
)
from app.schemas.user import UserPublicResponse
from app.services.notification_service import record_application_notification


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    """Ensure datetimes read from MongoDB carry explicit UTC tzinfo."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _compute_stats(docs: List[Dict[str, Any]]) -> ApplicationStatsResponse:
    counts = {
        "submitted": 0,
        "under_review": 0,
        "visit_proposed": 0,
        "visit_confirmed": 0,
        "visit_cancelled": 0,
        "completed": 0,
        "declined": 0,
        "withdrawn": 0,
    }
    active = 0
    for doc in docs:
        st = doc["status"]
        if st in counts:
            counts[st] += 1
        if doc.get("is_active", False):
            active += 1
    return ApplicationStatsResponse(
        total=len(docs),
        active=active,
        **counts,
    )


def _primary_image_url(prop_doc: Optional[Dict[str, Any]]) -> Optional[str]:
    if not prop_doc:
        return None
    images = prop_doc.get("images") or []
    if not images:
        return None
    primary = next((img for img in images if img.get("is_primary")), images[0])
    if primary.get("external_url"):
        return primary["external_url"]
    settings = get_settings()
    return f"{settings.API_PREFIX}/properties/{primary['property_id']}/images/{primary['image_id']}"


async def _hydrate_application(app_doc: Dict[str, Any]) -> ApplicationPublicResponse:
    """Project an application document into a privacy-safe public response."""
    properties = mongodb.get_collection("properties")
    users = mongodb.get_collection("users")
    verifications = mongodb.get_collection("verifications")
    prop_verifications = mongodb.get_collection("property_verifications")

    prop_doc = await properties.find_one({"property_id": app_doc["property_id"]})
    owner_user = await users.find_one(
        {"user_id": app_doc["owner_id"]},
        {"full_name": 1},
    )
    tenant_user = await users.find_one(
        {"user_id": app_doc["tenant_id"]},
        {"full_name": 1, "verification_status": 1, "created_at": 1},
    )

    owner_ver = await verifications.find_one(
        {"user_id": app_doc["owner_id"], "verification_type": "owner_identity"},
        {"status": 1},
    )
    tenant_ver = await verifications.find_one(
        {"user_id": app_doc["tenant_id"], "verification_type": "tenant_identity"},
        {"status": 1},
    )

    prop_ver_status = "not_started"
    if prop_doc and prop_doc.get("property_verification_id"):
        pv = await prop_verifications.find_one(
            {"property_verification_id": prop_doc["property_verification_id"]},
            {"status": 1},
        )
        if pv:
            prop_ver_status = pv["status"]

    owner_ver_status = owner_ver["status"] if owner_ver else "not_started"
    tenant_ver_status = (
        tenant_ver["status"]
        if tenant_ver
        else (tenant_user.get("verification_status", "not_started") if tenant_user else "not_started")
    )

    property_summary = ApplicationPropertySummary(
        property_id=app_doc["property_id"],
        title=prop_doc["title"] if prop_doc else "Property Listing",
        property_type=prop_doc["property_type"] if prop_doc else "apartment",
        locality=prop_doc["locality"] if prop_doc else "",
        city=prop_doc["city"] if prop_doc else "",
        state=prop_doc["state"] if prop_doc else "",
        rent_amount=int(prop_doc["rent_amount"]) if prop_doc else 0,
        security_deposit=int(prop_doc["security_deposit"]) if prop_doc else 0,
        primary_image_url=_primary_image_url(prop_doc),
        listing_status=prop_doc["listing_status"] if prop_doc else "unavailable",
        owner_display_name=owner_user["full_name"] if owner_user else "Property Owner",
        owner_verification_status=owner_ver_status,
        property_verification_status=prop_ver_status,
    )

    applicant_summary = ApplicationApplicantSummary(
        tenant_id=app_doc["tenant_id"],
        full_name=tenant_user["full_name"] if tenant_user else "Applicant",
        verification_status=tenant_ver_status,
        member_since=_as_utc(tenant_user["created_at"]) if tenant_user else _as_utc(app_doc["created_at"]),
    )

    slots_public: List[VisitSlotPublic] = []
    for slot in app_doc.get("visit_slots", []):
        s_utc = _as_utc(slot["start_datetime"])
        e_utc = _as_utc(slot["end_datetime"])
        slots_public.append(
            VisitSlotPublic(
                slot_id=slot["slot_id"],
                start_datetime=s_utc,
                end_datetime=e_utc,
                duration_minutes=int(slot["duration_minutes"]),
                display_timezone=slot.get("display_timezone", "Asia/Kolkata"),
                ist_label=format_ist_window(s_utc, e_utc),
                notes=slot.get("notes"),
                status=slot["status"],
                proposed_at=_as_utc(slot["proposed_at"]),
            )
        )

    vd = app_doc.get("visit_details") or {}
    vd_start = _as_utc(vd.get("start_datetime"))
    vd_end = _as_utc(vd.get("end_datetime"))
    visit_details = VisitDetailsPublic(
        status=vd.get("status", "none"),
        confirmed_slot_id=vd.get("confirmed_slot_id"),
        start_datetime=vd_start,
        end_datetime=vd_end,
        display_timezone=vd.get("display_timezone", "Asia/Kolkata"),
        ist_label=format_ist_window(vd_start, vd_end) if (vd_start and vd_end) else None,
        notes=vd.get("notes"),
        confirmed_at=_as_utc(vd.get("confirmed_at")),
        cancelled_at=_as_utc(vd.get("cancelled_at")),
        cancelled_by_role=vd.get("cancelled_by_role"),
        cancellation_reason=vd.get("cancellation_reason"),
        completed_at=_as_utc(vd.get("completed_at")),
        completion_notes=vd.get("completion_notes"),
    )

    history_public = [
        ApplicationHistoryEntryPublic(
            event_id=h["event_id"],
            event_type=h["event_type"],
            from_status=h.get("from_status"),
            to_status=h["to_status"],
            actor_role=h["actor_role"],
            summary=h["summary"],
            metadata=h.get("metadata") or {},
            timestamp=_as_utc(h["timestamp"]),
        )
        for h in app_doc.get("history", [])
    ]

    return ApplicationPublicResponse(
        application_id=app_doc["application_id"],
        property_id=app_doc["property_id"],
        tenant_id=app_doc["tenant_id"],
        status=app_doc["status"],
        is_active=bool(app_doc.get("is_active", True)),
        application_message=app_doc["application_message"],
        proposed_move_in_date=app_doc.get("proposed_move_in_date"),
        preferred_visit_slots=app_doc.get("preferred_visit_slots", []),
        property_summary=property_summary,
        applicant_summary=applicant_summary,
        visit_slots=slots_public,
        visit_details=visit_details,
        review_notes=app_doc.get("review_notes"),
        decline_reason=app_doc.get("decline_reason"),
        withdrawal_reason=app_doc.get("withdrawal_reason"),
        history=history_public,
        created_at=_as_utc(app_doc["created_at"]),
        updated_at=_as_utc(app_doc["updated_at"]),
    )


async def _get_application_for_actor(
    *,
    application_id: str,
    current_user: UserPublicResponse,
    allowed_roles: Tuple[str, ...],
) -> Dict[str, Any]:
    """Fetch application and enforce strict role + participant authorization."""
    if current_user.role not in allowed_roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to perform this action on an application.",
        )

    applications = mongodb.get_collection("applications")
    doc = await applications.find_one({"application_id": application_id})
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Rental application not found.",
        )

    if current_user.role == "tenant" and doc["tenant_id"] != current_user.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this rental application.",
        )

    if current_user.role == "owner" and doc["owner_id"] != current_user.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not own the property associated with this application.",
        )

    return doc


def _ensure_valid_transition(
    doc: Dict[str, Any],
    allowed_from_statuses: Tuple[str, ...],
    action_description: str,
) -> None:
    if doc["status"] not in allowed_from_statuses:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Cannot {action_description} while application status is "
                f"'{doc['status'].replace('_', ' ')}'."
            ),
        )


async def _check_confirmed_visit_overlap(
    *,
    owner_id: Optional[str],
    tenant_id: Optional[str],
    start_utc: datetime,
    end_utc: datetime,
    exclude_application_id: str,
) -> None:
    """Prevent double-booking confirmed visits for an owner or tenant."""
    or_clauses: List[Dict[str, Any]] = []
    if owner_id:
        or_clauses.append({"owner_id": owner_id})
    if tenant_id:
        or_clauses.append({"tenant_id": tenant_id})
    if not or_clauses:
        return

    applications = mongodb.get_collection("applications")
    confirmed_docs = await applications.find(
        {
            "is_active": True,
            "status": "visit_confirmed",
            "application_id": {"$ne": exclude_application_id},
            "$or": or_clauses,
        },
        {"application_id": 1, "owner_id": 1, "tenant_id": 1, "visit_details": 1},
    ).to_list(length=100)

    for existing in confirmed_docs:
        vd = existing.get("visit_details") or {}
        ex_start = _as_utc(vd.get("start_datetime"))
        ex_end = _as_utc(vd.get("end_datetime"))
        if not ex_start or not ex_end:
            continue
        if start_utc < ex_end and end_utc > ex_start:
            who = "Owner already has" if existing.get("owner_id") == owner_id else "You already have"
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"{who} another confirmed property visit overlapping "
                    f"{format_ist_window(start_utc, end_utc)}."
                ),
            )


# ---------------------------------------------------------------------------
# Public Service Operations
# ---------------------------------------------------------------------------


async def submit_application(
    *,
    current_user: UserPublicResponse,
    payload: ApplicationCreateRequest,
) -> ApplicationPublicResponse:
    """Submit a tenant rental application for a publicly eligible published property."""
    if current_user.role != "tenant":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Tenant accounts can submit rental applications.",
        )

    properties = mongodb.get_collection("properties")
    prop_doc = await properties.find_one({"property_id": payload.property_id})
    if prop_doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Property listing not found.",
        )

    if prop_doc["owner_id"] == current_user.user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot apply to your own property.",
        )

    if (
        prop_doc.get("listing_status") != "published"
        or prop_doc.get("publication_status") != "published"
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Applications can only be submitted for active published properties.",
        )

    applications = mongodb.get_collection("applications")
    previous_docs = (
        await applications.find(
            {"property_id": payload.property_id, "tenant_id": current_user.user_id}
        )
        .sort("created_at", -1)
        .limit(5)
        .to_list(length=5)
    )
    for prev in previous_docs:
        if prev.get("is_active", False):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You already have an active application for this property.",
            )
        if prev["status"] == "completed":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You have already completed a visit application for this property.",
            )
        if prev["status"] not in REAPPLICABLE_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An existing application prevents reapplication right now.",
            )

    owner_id = prop_doc["owner_id"]
    move_in_str = payload.proposed_move_in_date.isoformat() if payload.proposed_move_in_date else None
    app_doc = build_application_document(
        property_id=payload.property_id,
        tenant_id=current_user.user_id,
        owner_id=owner_id,
        application_message=payload.application_message,
        proposed_move_in_date=move_in_str,
        preferred_visit_slots=payload.preferred_visit_slots,
    )

    try:
        await applications.insert_one(app_doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have an active application for this property.",
        ) from exc

    try:
        await record_application_notification(
            user_id=owner_id,
            application_id=app_doc["application_id"],
            property_id=payload.property_id,
            event_type="application_submitted",
            title="New Rental Application Received",
            message=f"{current_user.full_name} submitted a rental application for '{prop_doc['title']}'.",
        )
    except Exception:
        await applications.delete_one({"application_id": app_doc["application_id"]})
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to persist owner notification for application submission.",
        )

    return await _hydrate_application(app_doc)


async def list_tenant_applications(
    *,
    current_user: UserPublicResponse,
    status_filter: Optional[str] = None,
    property_id: Optional[str] = None,
) -> ApplicationListResponse:
    """List applications belonging strictly to the authenticated tenant."""
    if current_user.role != "tenant":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Tenant accounts can view tenant applications.",
        )

    applications = mongodb.get_collection("applications")
    base_query: Dict[str, Any] = {"tenant_id": current_user.user_id}
    if property_id:
        base_query["property_id"] = property_id

    all_docs = (
        await applications.find(base_query)
        .sort("updated_at", -1)
        .to_list(length=200)
    )
    stats = _compute_stats(all_docs)

    filtered_docs = (
        [d for d in all_docs if d["status"] == status_filter]
        if status_filter
        else all_docs
    )
    items = [await _hydrate_application(d) for d in filtered_docs]
    return ApplicationListResponse(stats=stats, items=items)


async def list_owner_applications(
    *,
    current_user: UserPublicResponse,
    property_id: Optional[str] = None,
    status_filter: Optional[str] = None,
) -> ApplicationListResponse:
    """List applications received for properties owned by the authenticated owner."""
    if current_user.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Property Owner accounts can view received applications.",
        )

    if property_id:
        properties = mongodb.get_collection("properties")
        prop_doc = await properties.find_one({"property_id": property_id}, {"owner_id": 1})
        if prop_doc is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Property listing not found.",
            )
        if prop_doc["owner_id"] != current_user.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not own this property listing.",
            )

    applications = mongodb.get_collection("applications")
    base_query: Dict[str, Any] = {"owner_id": current_user.user_id}
    if property_id:
        base_query["property_id"] = property_id

    all_docs = (
        await applications.find(base_query)
        .sort("updated_at", -1)
        .to_list(length=250)
    )
    stats = _compute_stats(all_docs)

    filtered_docs = (
        [d for d in all_docs if d["status"] == status_filter]
        if status_filter
        else all_docs
    )
    items = [await _hydrate_application(d) for d in filtered_docs]
    return ApplicationListResponse(stats=stats, items=items)


async def get_application_detail(
    *,
    application_id: str,
    current_user: UserPublicResponse,
) -> ApplicationPublicResponse:
    """Retrieve one application if the caller is the applicant tenant or property owner."""
    doc = await _get_application_for_actor(
        application_id=application_id,
        current_user=current_user,
        allowed_roles=("tenant", "owner"),
    )
    return await _hydrate_application(doc)


async def mark_application_under_review(
    *,
    application_id: str,
    current_user: UserPublicResponse,
    review_notes: Optional[str] = None,
) -> ApplicationPublicResponse:
    """Owner moves a submitted application into under_review."""
    doc = await _get_application_for_actor(
        application_id=application_id,
        current_user=current_user,
        allowed_roles=("owner",),
    )
    _ensure_valid_transition(doc, ("submitted",), "mark under review")

    now = datetime.now(timezone.utc)
    history_entry = build_history_entry(
        event_type="review_started",
        from_status=doc["status"],
        to_status="under_review",
        actor_id=current_user.user_id,
        actor_role="owner",
        summary="Owner moved the application into review.",
        metadata={"review_notes": review_notes} if review_notes else {},
        timestamp=now,
    )

    applications = mongodb.get_collection("applications")
    update_set: Dict[str, Any] = {
        "status": "under_review",
        "updated_at": now,
    }
    if review_notes is not None:
        update_set["review_notes"] = review_notes

    updated = await applications.find_one_and_update(
        {"application_id": application_id, "owner_id": current_user.user_id, "status": "submitted"},
        {"$set": update_set, "$push": {"history": history_entry}},
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Application state changed concurrently. Please refresh.",
        )

    prop = await mongodb.get_collection("properties").find_one(
        {"property_id": doc["property_id"]}, {"title": 1}
    )
    prop_title = prop["title"] if prop else "the property"
    await record_application_notification(
        user_id=doc["tenant_id"],
        application_id=application_id,
        property_id=doc["property_id"],
        event_type="application_under_review",
        title="Application Under Review",
        message=f"The owner started reviewing your application for '{prop_title}'.",
    )
    return await _hydrate_application(updated)


async def decline_application(
    *,
    application_id: str,
    current_user: UserPublicResponse,
    reason: Optional[str] = None,
) -> ApplicationPublicResponse:
    """Owner declines an active non-confirmed application."""
    doc = await _get_application_for_actor(
        application_id=application_id,
        current_user=current_user,
        allowed_roles=("owner",),
    )
    _ensure_valid_transition(
        doc,
        ("submitted", "under_review", "visit_proposed", "visit_cancelled"),
        "decline application (cancel any confirmed visit first)",
    )

    now = datetime.now(timezone.utc)
    new_slots = []
    for slot in doc.get("visit_slots", []):
        copied = dict(slot)
        if copied.get("status") == "proposed":
            copied["status"] = "cancelled"
        new_slots.append(copied)

    visit_details = dict(doc.get("visit_details") or {})
    if visit_details.get("status") == "proposed":
        visit_details["status"] = "cancelled"
        visit_details["cancelled_at"] = now
        visit_details["cancelled_by"] = current_user.user_id
        visit_details["cancelled_by_role"] = "owner"
        visit_details["cancellation_reason"] = reason or "Application declined."

    history_entry = build_history_entry(
        event_type="application_declined",
        from_status=doc["status"],
        to_status="declined",
        actor_id=current_user.user_id,
        actor_role="owner",
        summary="Owner declined the rental application.",
        metadata={"reason": reason} if reason else {},
        timestamp=now,
    )

    applications = mongodb.get_collection("applications")
    updated = await applications.find_one_and_update(
        {
            "application_id": application_id,
            "owner_id": current_user.user_id,
            "status": doc["status"],
        },
        {
            "$set": {
                "status": "declined",
                "is_active": False,
                "decline_reason": reason,
                "visit_slots": new_slots,
                "visit_details": visit_details,
                "updated_at": now,
            },
            "$push": {"history": history_entry},
        },
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Application state changed concurrently. Please refresh.",
        )

    prop = await mongodb.get_collection("properties").find_one(
        {"property_id": doc["property_id"]}, {"title": 1}
    )
    prop_title = prop["title"] if prop else "the property"
    await record_application_notification(
        user_id=doc["tenant_id"],
        application_id=application_id,
        property_id=doc["property_id"],
        event_type="application_declined",
        title="Application Declined",
        message=f"Your application for '{prop_title}' was declined by the owner.",
    )
    return await _hydrate_application(updated)


async def withdraw_application(
    *,
    application_id: str,
    current_user: UserPublicResponse,
    reason: Optional[str] = None,
) -> ApplicationPublicResponse:
    """Tenant withdraws their active application cleanly (cancelling any confirmed/proposed visit)."""
    doc = await _get_application_for_actor(
        application_id=application_id,
        current_user=current_user,
        allowed_roles=("tenant",),
    )
    _ensure_valid_transition(
        doc,
        ("submitted", "under_review", "visit_proposed", "visit_confirmed", "visit_cancelled"),
        "withdraw application",
    )

    now = datetime.now(timezone.utc)
    had_confirmed_visit = doc["status"] == "visit_confirmed"

    new_slots = []
    for slot in doc.get("visit_slots", []):
        copied = dict(slot)
        if copied.get("status") in ("proposed", "confirmed"):
            copied["status"] = "cancelled"
        new_slots.append(copied)

    visit_details = dict(doc.get("visit_details") or {})
    if visit_details.get("status") in ("proposed", "confirmed"):
        visit_details["status"] = "cancelled"
        visit_details["cancelled_at"] = now
        visit_details["cancelled_by"] = current_user.user_id
        visit_details["cancelled_by_role"] = "tenant"
        visit_details["cancellation_reason"] = reason or "Application withdrawn by tenant."

    history_entry = build_history_entry(
        event_type="application_withdrawn",
        from_status=doc["status"],
        to_status="withdrawn",
        actor_id=current_user.user_id,
        actor_role="tenant",
        summary=(
            "Tenant withdrew application and cancelled confirmed visit."
            if had_confirmed_visit
            else "Tenant withdrew rental application."
        ),
        metadata={"reason": reason} if reason else {},
        timestamp=now,
    )

    applications = mongodb.get_collection("applications")
    updated = await applications.find_one_and_update(
        {
            "application_id": application_id,
            "tenant_id": current_user.user_id,
            "status": doc["status"],
        },
        {
            "$set": {
                "status": "withdrawn",
                "is_active": False,
                "withdrawal_reason": reason,
                "visit_slots": new_slots,
                "visit_details": visit_details,
                "updated_at": now,
            },
            "$push": {"history": history_entry},
        },
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Application state changed concurrently. Please refresh.",
        )

    prop = await mongodb.get_collection("properties").find_one(
        {"property_id": doc["property_id"]}, {"title": 1}
    )
    prop_title = prop["title"] if prop else "your property"
    await record_application_notification(
        user_id=doc["owner_id"],
        application_id=application_id,
        property_id=doc["property_id"],
        event_type="application_withdrawn",
        title="Application Withdrawn",
        message=f"{current_user.full_name} withdrew their application for '{prop_title}'.",
    )
    return await _hydrate_application(updated)


async def propose_visit_slots(
    *,
    application_id: str,
    current_user: UserPublicResponse,
    payload: VisitProposeRequest,
) -> ApplicationPublicResponse:
    """Owner proposes 1-5 future non-overlapping visit slots for an active application."""
    doc = await _get_application_for_actor(
        application_id=application_id,
        current_user=current_user,
        allowed_roles=("owner",),
    )
    _ensure_valid_transition(
        doc,
        ("submitted", "under_review", "visit_proposed", "visit_cancelled"),
        "propose visit slots",
    )

    for slot_in in payload.slots:
        await _check_confirmed_visit_overlap(
            owner_id=current_user.user_id,
            tenant_id=None,
            start_utc=slot_in.start_datetime,
            end_utc=slot_in.end_datetime,
            exclude_application_id=application_id,
        )

    now = datetime.now(timezone.utc)
    existing_slots = []
    for slot in doc.get("visit_slots", []):
        copied = dict(slot)
        if copied.get("status") == "proposed":
            copied["status"] = "superseded"
        existing_slots.append(copied)

    new_proposed = [
        build_visit_slot_record(
            start_datetime=s.start_datetime,
            end_datetime=s.end_datetime,
            duration_minutes=int((s.end_datetime - s.start_datetime).total_seconds() // 60),
            notes=s.notes,
            proposed_by=current_user.user_id,
            proposed_at=now,
        )
        for s in payload.slots
    ]

    visit_details = {
        "status": "proposed",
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
    }

    history_entry = build_history_entry(
        event_type="visit_slots_proposed",
        from_status=doc["status"],
        to_status="visit_proposed",
        actor_id=current_user.user_id,
        actor_role="owner",
        summary=f"Owner proposed {len(new_proposed)} visit slot(s).",
        metadata={"slot_ids": [s["slot_id"] for s in new_proposed]},
        timestamp=now,
    )

    applications = mongodb.get_collection("applications")
    updated = await applications.find_one_and_update(
        {
            "application_id": application_id,
            "owner_id": current_user.user_id,
            "status": doc["status"],
        },
        {
            "$set": {
                "status": "visit_proposed",
                "visit_slots": existing_slots + new_proposed,
                "visit_details": visit_details,
                "updated_at": now,
            },
            "$push": {"history": history_entry},
        },
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Application state changed concurrently. Please refresh.",
        )

    prop = await mongodb.get_collection("properties").find_one(
        {"property_id": doc["property_id"]}, {"title": 1}
    )
    prop_title = prop["title"] if prop else "the property"
    await record_application_notification(
        user_id=doc["tenant_id"],
        application_id=application_id,
        property_id=doc["property_id"],
        event_type="visit_proposed",
        title="Visit Slots Proposed",
        message=f"The owner proposed {len(new_proposed)} visit time slot(s) for '{prop_title}'. Please confirm one.",
    )
    return await _hydrate_application(updated)


async def confirm_visit_slot(
    *,
    application_id: str,
    current_user: UserPublicResponse,
    slot_id: str,
) -> ApplicationPublicResponse:
    """Tenant selects and confirms one proposed visit slot."""
    doc = await _get_application_for_actor(
        application_id=application_id,
        current_user=current_user,
        allowed_roles=("tenant",),
    )
    _ensure_valid_transition(doc, ("visit_proposed",), "confirm a visit slot")

    target_slot = next((s for s in doc.get("visit_slots", []) if s["slot_id"] == slot_id), None)
    if target_slot is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Proposed visit slot not found for this application.",
        )
    if target_slot.get("status") != "proposed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"This visit slot is no longer available (status: {target_slot.get('status')}).",
        )

    slot_start = _as_utc(target_slot["start_datetime"])
    slot_end = _as_utc(target_slot["end_datetime"])
    now = datetime.now(timezone.utc)
    if slot_start <= now:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This visit slot has already expired. Ask the owner to propose updated slots.",
        )

    await _check_confirmed_visit_overlap(
        owner_id=doc["owner_id"],
        tenant_id=current_user.user_id,
        start_utc=slot_start,
        end_utc=slot_end,
        exclude_application_id=application_id,
    )

    updated_slots = []
    for slot in doc.get("visit_slots", []):
        copied = dict(slot)
        if copied["slot_id"] == slot_id:
            copied["status"] = "confirmed"
        elif copied.get("status") == "proposed":
            copied["status"] = "superseded"
        updated_slots.append(copied)

    visit_details = {
        "status": "confirmed",
        "confirmed_slot_id": slot_id,
        "start_datetime": slot_start,
        "end_datetime": slot_end,
        "display_timezone": "Asia/Kolkata",
        "notes": target_slot.get("notes"),
        "confirmed_at": now,
        "confirmed_by": current_user.user_id,
        "cancelled_at": None,
        "cancelled_by": None,
        "cancelled_by_role": None,
        "cancellation_reason": None,
        "completed_at": None,
        "completed_by": None,
        "completion_notes": None,
    }

    ist_window = format_ist_window(slot_start, slot_end)
    history_entry = build_history_entry(
        event_type="visit_confirmed",
        from_status="visit_proposed",
        to_status="visit_confirmed",
        actor_id=current_user.user_id,
        actor_role="tenant",
        summary=f"Tenant confirmed property visit for {ist_window}.",
        metadata={"slot_id": slot_id},
        timestamp=now,
    )

    applications = mongodb.get_collection("applications")
    updated = await applications.find_one_and_update(
        {
            "application_id": application_id,
            "tenant_id": current_user.user_id,
            "status": "visit_proposed",
            "visit_slots": {"$elemMatch": {"slot_id": slot_id, "status": "proposed"}},
        },
        {
            "$set": {
                "status": "visit_confirmed",
                "visit_slots": updated_slots,
                "visit_details": visit_details,
                "updated_at": now,
            },
            "$push": {"history": history_entry},
        },
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Visit slot could not be confirmed due to a concurrent update.",
        )

    prop = await mongodb.get_collection("properties").find_one(
        {"property_id": doc["property_id"]}, {"title": 1}
    )
    prop_title = prop["title"] if prop else "your property"
    await record_application_notification(
        user_id=doc["owner_id"],
        application_id=application_id,
        property_id=doc["property_id"],
        event_type="visit_confirmed",
        title="Property Visit Confirmed",
        message=f"{current_user.full_name} confirmed a visit for '{prop_title}' on {ist_window}.",
    )
    return await _hydrate_application(updated)


async def cancel_visit(
    *,
    application_id: str,
    current_user: UserPublicResponse,
    reason: Optional[str] = None,
) -> ApplicationPublicResponse:
    """Cancel a confirmed visit (tenant or owner) or revoke proposed slots (owner)."""
    doc = await _get_application_for_actor(
        application_id=application_id,
        current_user=current_user,
        allowed_roles=("tenant", "owner"),
    )

    if current_user.role == "tenant":
        _ensure_valid_transition(doc, ("visit_confirmed",), "cancel a confirmed visit")
    else:
        _ensure_valid_transition(doc, ("visit_confirmed", "visit_proposed"), "cancel the visit")

    now = datetime.now(timezone.utc)
    updated_slots = []
    for slot in doc.get("visit_slots", []):
        copied = dict(slot)
        if copied.get("status") in ("confirmed", "proposed"):
            copied["status"] = "cancelled"
        updated_slots.append(copied)

    visit_details = dict(doc.get("visit_details") or {})
    visit_details["status"] = "cancelled"
    visit_details["cancelled_at"] = now
    visit_details["cancelled_by"] = current_user.user_id
    visit_details["cancelled_by_role"] = current_user.role
    visit_details["cancellation_reason"] = reason

    history_entry = build_history_entry(
        event_type="visit_cancelled",
        from_status=doc["status"],
        to_status="visit_cancelled",
        actor_id=current_user.user_id,
        actor_role=current_user.role,
        summary=f"Visit cancelled by {current_user.role}.",
        metadata={"reason": reason} if reason else {},
        timestamp=now,
    )

    applications = mongodb.get_collection("applications")
    updated = await applications.find_one_and_update(
        {
            "application_id": application_id,
            "status": doc["status"],
        },
        {
            "$set": {
                "status": "visit_cancelled",
                "visit_slots": updated_slots,
                "visit_details": visit_details,
                "updated_at": now,
            },
            "$push": {"history": history_entry},
        },
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Visit state changed concurrently. Please refresh.",
        )

    prop = await mongodb.get_collection("properties").find_one(
        {"property_id": doc["property_id"]}, {"title": 1}
    )
    prop_title = prop["title"] if prop else "the property"
    other_user_id = doc["owner_id"] if current_user.role == "tenant" else doc["tenant_id"]
    actor_label = "The tenant" if current_user.role == "tenant" else "The owner"
    await record_application_notification(
        user_id=other_user_id,
        application_id=application_id,
        property_id=doc["property_id"],
        event_type="visit_cancelled",
        title="Scheduled Visit Cancelled",
        message=f"{actor_label} cancelled the scheduled visit for '{prop_title}'.",
    )
    return await _hydrate_application(updated)


async def complete_visit(
    *,
    application_id: str,
    current_user: UserPublicResponse,
    completion_notes: Optional[str] = None,
) -> ApplicationPublicResponse:
    """Owner marks a confirmed property visit as completed."""
    doc = await _get_application_for_actor(
        application_id=application_id,
        current_user=current_user,
        allowed_roles=("owner",),
    )
    _ensure_valid_transition(doc, ("visit_confirmed",), "mark visit completed")

    now = datetime.now(timezone.utc)
    updated_slots = []
    for slot in doc.get("visit_slots", []):
        copied = dict(slot)
        if copied.get("status") == "confirmed":
            copied["status"] = "completed"
        updated_slots.append(copied)

    visit_details = dict(doc.get("visit_details") or {})
    visit_details["status"] = "completed"
    visit_details["completed_at"] = now
    visit_details["completed_by"] = current_user.user_id
    visit_details["completion_notes"] = completion_notes

    history_entry = build_history_entry(
        event_type="visit_completed",
        from_status="visit_confirmed",
        to_status="completed",
        actor_id=current_user.user_id,
        actor_role="owner",
        summary="Owner marked the scheduled property visit as completed.",
        metadata={"completion_notes": completion_notes} if completion_notes else {},
        timestamp=now,
    )

    applications = mongodb.get_collection("applications")
    updated = await applications.find_one_and_update(
        {
            "application_id": application_id,
            "owner_id": current_user.user_id,
            "status": "visit_confirmed",
        },
        {
            "$set": {
                "status": "completed",
                "is_active": False,
                "visit_slots": updated_slots,
                "visit_details": visit_details,
                "updated_at": now,
            },
            "$push": {"history": history_entry},
        },
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Application state changed concurrently. Please refresh.",
        )

    prop = await mongodb.get_collection("properties").find_one(
        {"property_id": doc["property_id"]}, {"title": 1}
    )
    prop_title = prop["title"] if prop else "the property"
    await record_application_notification(
        user_id=doc["tenant_id"],
        application_id=application_id,
        property_id=doc["property_id"],
        event_type="visit_completed",
        title="Property Visit Completed",
        message=f"Your visit for '{prop_title}' has been marked completed by the owner.",
    )
    return await _hydrate_application(updated)

