"""Digital verification workflow, document metadata, property foundation, and review services."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException, UploadFile, status
from pydantic import ValidationError
from pymongo.errors import DuplicateKeyError

from app.database import mongodb
from app.models.verification import (
    build_document_metadata_record,
    build_property_verification_record,
    build_verification_document,
)
from app.schemas.user import UserPublicResponse
from app.schemas.verification import (
    AdminVerificationSummaryItem,
    DocumentMetadataPublic,
    OwnerSubmittedInfoSchema,
    PropertyVerificationInitiateRequest,
    PropertyVerificationPublicResponse,
    TenantSubmittedInfoSchema,
    VerificationPublicResponse,
    VerificationReviewDecisionRequest,
)
from app.services.audit_service import record_audit_event
from app.services.notification_service import (
    record_admin_notification,
    record_verification_notification,
)
from app.services.storage_service import get_document_storage, validate_and_read_upload

EDITABLE_STATUSES = {"draft", "additional_information_required", "rejected"}
REVIEWABLE_STATUSES = {"submitted", "under_review"}

ALLOWED_USER_TYPES_BY_ROLE = {
    "tenant": "tenant_identity",
    "owner": "owner_identity",
}


def _to_document_public(doc: Dict[str, Any]) -> DocumentMetadataPublic:
    return DocumentMetadataPublic(
        document_id=doc["document_id"],
        verification_id=doc["verification_id"],
        document_type=doc["document_type"],
        original_filename=doc["original_filename"],
        upload_timestamp=doc["upload_timestamp"],
        mime_type=doc["mime_type"],
        file_size=doc["file_size"],
        upload_status=doc.get("upload_status", "stored_private"),
    )


async def _fetch_documents_for_verification(verification_id: str) -> List[DocumentMetadataPublic]:
    vdocs = mongodb.get_collection("verification_documents")
    docs = await vdocs.find({"verification_id": verification_id}).sort("upload_timestamp", 1).to_list(length=50)
    return [_to_document_public(d) for d in docs]


async def _to_verification_response(doc: Dict[str, Any]) -> VerificationPublicResponse:
    documents = await _fetch_documents_for_verification(doc["verification_id"])
    return VerificationPublicResponse(
        verification_id=doc["verification_id"],
        user_id=doc["user_id"],
        verification_type=doc["verification_type"],
        status=doc["status"],
        submitted_information=doc.get("submitted_information", {}),
        documents=documents,
        consent_accepted=bool(doc.get("consent_accepted", False)),
        consent_timestamp=doc.get("consent_timestamp"),
        version=int(doc.get("version", 0)),
        submission_history=doc.get("submission_history", []),
        review_history=doc.get("review_history", []),
        submitted_at=doc.get("submitted_at"),
        reviewed_at=doc.get("reviewed_at"),
        reviewer_id=doc.get("reviewer_id"),
        review_notes=doc.get("review_notes"),
        rejection_reason=doc.get("rejection_reason"),
        requested_additional_information=doc.get("requested_additional_information"),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


def _validate_submitted_info_for_type(
    verification_type: str,
    raw_info: Dict[str, Any],
) -> Dict[str, Any]:
    """Validate and normalize submitted payload according to verification_type."""
    try:
        if verification_type == "tenant_identity":
            model = TenantSubmittedInfoSchema.model_validate(raw_info)
        elif verification_type == "owner_identity":
            model = OwnerSubmittedInfoSchema.model_validate(raw_info)
        else:
            raise HTTPException(status_code=400, detail="Unsupported verification type.")
        return model.model_dump(mode="json")
    except ValidationError as exc:
        first_err = exc.errors()[0]
        loc = " -> ".join(str(p) for p in first_err.get("loc", []))
        msg = first_err.get("msg", "Invalid verification data.").replace("Value error, ", "")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"{loc}: {msg}" if loc else msg,
        ) from exc


async def _sync_user_verification_status(user_id: str, new_status: str) -> None:
    users = mongodb.get_collection("users")
    await users.update_one(
        {"user_id": user_id},
        {"$set": {"verification_status": new_status, "updated_at": datetime.now(timezone.utc)}},
    )


async def initiate_user_verification(
    current_user: UserPublicResponse,
) -> VerificationPublicResponse:
    """Create or return the user's role-appropriate verification record."""
    expected_type = ALLOWED_USER_TYPES_BY_ROLE.get(current_user.role)
    if not expected_type:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only tenant and property owner accounts undergo applicant verification.",
        )

    verifications = mongodb.get_collection("verifications")
    existing = await verifications.find_one(
        {"user_id": current_user.user_id, "verification_type": expected_type}
    )
    if existing is not None:
        return await _to_verification_response(existing)

    initial_info: Dict[str, Any] = {
        "full_name": current_user.full_name,
        "phone_number": current_user.phone_number or "",
    }
    doc = build_verification_document(
        user_id=current_user.user_id,
        verification_type=expected_type,
        submitted_information=initial_info,
    )
    try:
        await verifications.insert_one(doc)
    except DuplicateKeyError:
        existing_race = await verifications.find_one(
            {"user_id": current_user.user_id, "verification_type": expected_type}
        )
        if existing_race is not None:
            return await _to_verification_response(existing_race)
        raise
    await _sync_user_verification_status(current_user.user_id, "draft")
    return await _to_verification_response(doc)


async def get_my_verification(
    current_user: UserPublicResponse,
) -> Optional[VerificationPublicResponse]:
    """Return the authenticated user's verification record, or None if not initiated."""
    expected_type = ALLOWED_USER_TYPES_BY_ROLE.get(current_user.role)
    if not expected_type:
        return None

    verifications = mongodb.get_collection("verifications")
    doc = await verifications.find_one(
        {"user_id": current_user.user_id, "verification_type": expected_type}
    )
    if doc is None:
        return None
    return await _to_verification_response(doc)


async def _get_owned_verification_or_403(
    verification_id: str,
    user_id: str,
) -> Dict[str, Any]:
    verifications = mongodb.get_collection("verifications")
    doc = await verifications.find_one({"verification_id": verification_id})
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Verification record not found.")
    if doc["user_id"] != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access this verification record.",
        )
    return doc


async def update_verification_draft(
    *,
    verification_id: str,
    current_user: UserPublicResponse,
    submitted_information: Dict[str, Any],
    consent_accepted: bool,
) -> VerificationPublicResponse:
    """Save draft edits while verification is in draft, additional_information_required, or rejected."""
    doc = await _get_owned_verification_or_403(verification_id, current_user.user_id)
    if doc["status"] not in EDITABLE_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot modify verification while status is '{doc['status']}'.",
        )

    # Validate against full schema only if user attempts to save fields; reject Aadhaar-like patterns always.
    for key, val in submitted_information.items():
        if isinstance(val, str) and len(val) >= 12:
            # Check via regex helper by validating known fields if complete, or explicit pattern check
            from app.schemas.verification import _reject_full_gov_id

            try:
                _reject_full_gov_id(val, key)
            except ValueError as exc:
                raise HTTPException(status_code=422, detail=str(exc)) from exc

    now = datetime.now(timezone.utc)
    verifications = mongodb.get_collection("verifications")
    updated = await verifications.find_one_and_update(
        {"verification_id": verification_id, "user_id": current_user.user_id},
        {
            "$set": {
                "submitted_information": submitted_information,
                "consent_accepted": bool(consent_accepted),
                "consent_timestamp": now if consent_accepted else None,
                "updated_at": now,
            }
        },
        return_document=True,
    )
    return await _to_verification_response(updated)


async def upload_verification_document(
    *,
    verification_id: str,
    current_user: UserPublicResponse,
    document_type: str,
    file: UploadFile,
) -> DocumentMetadataPublic:
    """Validate and store supporting evidence privately for an editable verification."""
    doc = await _get_owned_verification_or_403(verification_id, current_user.user_id)
    if doc["status"] not in EDITABLE_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Documents cannot be uploaded while status is '{doc['status']}'.",
        )

    cleaned_doc_type = document_type.strip()[:60]
    if len(cleaned_doc_type) < 2:
        raise HTTPException(status_code=400, detail="A valid document_type is required.")

    content, detected_mime, safe_name, size = await validate_and_read_upload(file)
    storage = get_document_storage()
    storage_identifier = await storage.save_document(
        verification_id=verification_id,
        content=content,
        mime_type=detected_mime,
    )

    meta_doc = build_document_metadata_record(
        verification_id=verification_id,
        user_id=current_user.user_id,
        document_type=cleaned_doc_type,
        original_filename=safe_name,
        storage_identifier=storage_identifier,
        storage_backend=storage.backend_name,
        mime_type=detected_mime,
        file_size=size,
    )

    vdocs = mongodb.get_collection("verification_documents")
    await vdocs.insert_one(meta_doc)

    verifications = mongodb.get_collection("verifications")
    await verifications.update_one(
        {"verification_id": verification_id},
        {
            "$addToSet": {"document_ids": meta_doc["document_id"]},
            "$set": {"updated_at": datetime.now(timezone.utc)},
        },
    )

    return _to_document_public(meta_doc)


async def delete_verification_document(
    *,
    verification_id: str,
    document_id: str,
    current_user: UserPublicResponse,
) -> None:
    """Remove a document from an editable verification record."""
    doc = await _get_owned_verification_or_403(verification_id, current_user.user_id)
    if doc["status"] not in EDITABLE_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Documents cannot be deleted while status is '{doc['status']}'.",
        )

    vdocs = mongodb.get_collection("verification_documents")
    meta = await vdocs.find_one({"document_id": document_id, "verification_id": verification_id})
    if meta is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    storage = get_document_storage()
    await storage.delete_document(storage_identifier=meta["storage_identifier"])
    await vdocs.delete_one({"document_id": document_id})

    verifications = mongodb.get_collection("verifications")
    await verifications.update_one(
        {"verification_id": verification_id},
        {
            "$pull": {"document_ids": document_id},
            "$set": {"updated_at": datetime.now(timezone.utc)},
        },
    )


async def get_authorized_document_content(
    *,
    verification_id: str,
    document_id: str,
    current_user: UserPublicResponse,
) -> Tuple[bytes, str, str]:
    """Authorize owner or reviewer/admin before streaming private document bytes."""
    vdocs = mongodb.get_collection("verification_documents")
    meta = await vdocs.find_one({"document_id": document_id, "verification_id": verification_id})
    if meta is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    is_reviewer = current_user.role in {"reviewer", "admin"}
    is_owner = meta["user_id"] == current_user.user_id
    if not (is_owner or is_reviewer):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access this document.",
        )

    storage = get_document_storage()
    content = await storage.read_document(storage_identifier=meta["storage_identifier"])
    return content, meta["mime_type"], meta["original_filename"]


async def submit_verification(
    *,
    verification_id: str,
    current_user: UserPublicResponse,
    submitted_information: Optional[Dict[str, Any]],
    consent_accepted: bool,
) -> VerificationPublicResponse:
    """Validate completeness, consent, and documents, then submit for review."""
    doc = await _get_owned_verification_or_403(verification_id, current_user.user_id)
    if doc["status"] not in EDITABLE_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Verification cannot be submitted from status '{doc['status']}'.",
        )

    if not consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="You must accept the verification consent and accuracy declaration before submitting.",
        )

    raw_info = submitted_information if submitted_information is not None else doc.get("submitted_information", {})
    validated_info = _validate_submitted_info_for_type(doc["verification_type"], raw_info)

    documents = await _fetch_documents_for_verification(verification_id)
    if len(documents) == 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please upload at least one supporting document (PDF, JPEG, or PNG) before submitting.",
        )

    now = datetime.now(timezone.utc)
    next_version = int(doc.get("version", 0)) + 1
    is_resubmission = next_version > 1

    history_entry = {
        "version": next_version,
        "submitted_at": now,
        "document_count": len(documents),
        "note": "Resubmitted after review feedback" if is_resubmission else "Initial verification submission",
    }

    verifications = mongodb.get_collection("verifications")
    updated = await verifications.find_one_and_update(
        {"verification_id": verification_id, "user_id": current_user.user_id},
        {
            "$set": {
                "status": "submitted",
                "submitted_information": validated_info,
                "consent_accepted": True,
                "consent_timestamp": now,
                "version": next_version,
                "submitted_at": now,
                "rejection_reason": None,
                "requested_additional_information": None,
                "updated_at": now,
            },
            "$push": {"submission_history": history_entry},
        },
        return_document=True,
    )

    await _sync_user_verification_status(current_user.user_id, "submitted")
    await record_verification_notification(
        user_id=current_user.user_id,
        verification_id=verification_id,
        event_type="submission_received",
        title="Verification Submission Received",
        message=(
            f"Your verification submission (v{next_version}) has been received and queued for review."
        ),
    )
    await record_admin_notification(
        event_type="verification_pending",
        target_type="verification",
        target_id=verification_id,
        title="New Pending User Verification",
        message=(
            f"{current_user.full_name} ({doc['verification_type'].replace('_', ' ')}) submitted v{next_version} for review."
        ),
    )

    return await _to_verification_response(updated)


# ---------------------------------------------------------------------------
# Reviewer / Admin Operations
# ---------------------------------------------------------------------------


async def list_verifications_for_review(
    *,
    verification_type: Optional[str] = None,
    status_filter: Optional[str] = None,
) -> List[AdminVerificationSummaryItem]:
    """List verification records for authorized reviewers/admins with applicant context."""
    query: Dict[str, Any] = {}
    if verification_type:
        query["verification_type"] = verification_type
    if status_filter:
        query["status"] = status_filter

    verifications = mongodb.get_collection("verifications")
    users = mongodb.get_collection("users")

    docs = await verifications.find(query).sort("updated_at", -1).to_list(length=100)
    user_ids = list({d["user_id"] for d in docs})
    user_docs = await users.find(
        {"user_id": {"$in": user_ids}},
        {"user_id": 1, "full_name": 1, "email": 1, "role": 1},
    ).to_list(length=100)
    user_map = {u["user_id"]: u for u in user_docs}

    items: List[AdminVerificationSummaryItem] = []
    for doc in docs:
        base = await _to_verification_response(doc)
        applicant = user_map.get(doc["user_id"], {})
        items.append(
            AdminVerificationSummaryItem(
                **base.model_dump(),
                applicant_name=applicant.get("full_name", "Unknown User"),
                applicant_email=applicant.get("email", ""),
                applicant_role=applicant.get("role", "unknown"),
            )
        )
    return items


async def get_verification_for_review(verification_id: str) -> AdminVerificationSummaryItem:
    """Retrieve a single verification submission for reviewer inspection."""
    verifications = mongodb.get_collection("verifications")
    doc = await verifications.find_one({"verification_id": verification_id})
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Verification record not found.")

    users = mongodb.get_collection("users")
    applicant = await users.find_one(
        {"user_id": doc["user_id"]},
        {"user_id": 1, "full_name": 1, "email": 1, "role": 1},
    ) or {}

    base = await _to_verification_response(doc)
    return AdminVerificationSummaryItem(
        **base.model_dump(),
        applicant_name=applicant.get("full_name", "Unknown User"),
        applicant_email=applicant.get("email", ""),
        applicant_role=applicant.get("role", "unknown"),
    )


async def apply_review_decision(
    *,
    verification_id: str,
    reviewer: UserPublicResponse,
    decision: VerificationReviewDecisionRequest,
) -> AdminVerificationSummaryItem:
    """Execute a reviewer transition (start_review, approve, reject, request_info) with audit logging."""
    verifications = mongodb.get_collection("verifications")
    doc = await verifications.find_one({"verification_id": verification_id})
    if doc is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Verification record not found.")

    if doc["user_id"] == reviewer.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Reviewers cannot review or approve their own verification.",
        )

    current_status = doc["status"]
    now = datetime.now(timezone.utc)

    if decision.action == "start_review":
        if current_status != "submitted":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Can only start review from 'submitted' status (current: '{current_status}').",
            )
        target_status = "under_review"
        reason_or_request = None
        notif_title = "Verification Review Started"
        notif_msg = "A RentTrust reviewer has started reviewing your verification submission."

    elif decision.action == "approve":
        if current_status not in REVIEWABLE_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Can only approve from 'submitted' or 'under_review' (current: '{current_status}').",
            )
        target_status = "approved"
        reason_or_request = None
        notif_title = "Verification Approved by RentTrust"
        notif_msg = (
            "Your submitted onboarding information and evidence have been approved by RentTrust."
        )

    elif decision.action == "reject":
        if current_status not in REVIEWABLE_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Can only reject from 'submitted' or 'under_review' (current: '{current_status}').",
            )
        reason = (decision.rejection_reason or "").strip()
        if len(reason) < 5:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="A clear rejection reason (minimum 5 characters) is required.",
            )
        target_status = "rejected"
        reason_or_request = reason
        notif_title = "Verification Requires Attention (Rejected)"
        notif_msg = f"Your verification was rejected: {reason}. You may update and resubmit."

    elif decision.action == "request_info":
        if current_status not in REVIEWABLE_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Can only request additional info from 'submitted' or 'under_review' (current: '{current_status}').",
            )
        req_info = (decision.requested_additional_information or "").strip()
        if len(req_info) < 5:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Specify what additional information or document is required (min 5 characters).",
            )
        target_status = "additional_information_required"
        reason_or_request = req_info
        notif_title = "Additional Information Requested"
        notif_msg = f"Reviewer requested additional details: {req_info}"
    else:
        raise HTTPException(status_code=400, detail="Invalid review action.")

    review_entry = {
        "action": target_status,
        "reviewer_id": reviewer.user_id,
        "reviewer_name": reviewer.full_name,
        "reviewed_at": now,
        "review_notes": (decision.review_notes or "").strip() or None,
        "reason_or_request": reason_or_request,
    }

    set_fields: Dict[str, Any] = {
        "status": target_status,
        "reviewer_id": reviewer.user_id,
        "reviewed_at": now,
        "review_notes": (decision.review_notes or "").strip() or None,
        "updated_at": now,
    }
    if target_status == "rejected":
        set_fields["rejection_reason"] = reason_or_request
        set_fields["requested_additional_information"] = None
    elif target_status == "additional_information_required":
        set_fields["requested_additional_information"] = reason_or_request
        set_fields["rejection_reason"] = None
    elif target_status == "approved":
        set_fields["rejection_reason"] = None
        set_fields["requested_additional_information"] = None

    await verifications.update_one(
        {"verification_id": verification_id},
        {
            "$set": set_fields,
            "$push": {"review_history": review_entry},
        },
    )

    # Sync user profile verification_status ONLY for user identity verification.
    # Owner verification NEVER auto-verifies properties.
    if doc["verification_type"] in {"tenant_identity", "owner_identity"}:
        await _sync_user_verification_status(doc["user_id"], target_status)

    try:
        await record_audit_event(
            actor=reviewer,
            action_type="verification_reviewed",
            target_type="verification",
            target_id=verification_id,
            reason_or_summary=f"Verification status updated from {current_status} to {target_status}.",
            metadata={
                "verification_type": doc["verification_type"],
                "new_status": target_status,
                "subject_user_id": doc["user_id"],
            },
        )
    except Exception:
        await verifications.update_one(
            {"verification_id": verification_id},
            {
                "$set": {
                    "status": current_status,
                    "reviewer_id": doc.get("reviewer_id"),
                    "reviewed_at": doc.get("reviewed_at"),
                    "review_notes": doc.get("review_notes"),
                    "rejection_reason": doc.get("rejection_reason"),
                    "requested_additional_information": doc.get("requested_additional_information"),
                    "review_history": doc.get("review_history", []),
                }
            },
        )
        if doc["verification_type"] in {"tenant_identity", "owner_identity"}:
            await _sync_user_verification_status(doc["user_id"], current_status)
        raise

    await record_verification_notification(
        user_id=doc["user_id"],
        verification_id=verification_id,
        event_type=f"review_{target_status}",
        title=notif_title,
        message=notif_msg,
    )

    return await get_verification_for_review(verification_id)


# ---------------------------------------------------------------------------
# Property Verification Foundation (Phase 4 Listing Integration Ready)
# ---------------------------------------------------------------------------


async def initiate_property_verification_foundation(
    *,
    current_user: UserPublicResponse,
    payload: PropertyVerificationInitiateRequest,
) -> PropertyVerificationPublicResponse:
    """Create a property-specific verification foundation record for an owner."""
    if current_user.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Property Owner accounts can create property verification records.",
        )

    prop_verifications = mongodb.get_collection("property_verifications")
    record = build_property_verification_record(
        owner_user_id=current_user.user_id,
        property_id=payload.property_id,
        property_details={
            "property_title": payload.property_title.strip(),
            "address_line1": payload.address_line1.strip(),
            "city": payload.city.strip(),
            "state": payload.state.strip(),
            "postal_code": payload.postal_code.strip(),
        },
        authority_claim={
            "authority_basis": payload.authority_basis,
            "notes": (payload.notes or "").strip() or None,
        },
    )
    await prop_verifications.insert_one(record)
    return PropertyVerificationPublicResponse(
        **{k: v for k, v in record.items() if k not in {"_id", "document_ids"}},
        documents=[],
    )


async def list_my_property_verifications(
    current_user: UserPublicResponse,
) -> List[PropertyVerificationPublicResponse]:
    """List property verification foundation records belonging to the authenticated owner."""
    if current_user.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Property Owner accounts can view property verification records.",
        )

    prop_verifications = mongodb.get_collection("property_verifications")
    docs = await prop_verifications.find(
        {"owner_user_id": current_user.user_id}
    ).sort("created_at", -1).to_list(length=50)

    results: List[PropertyVerificationPublicResponse] = []
    for doc in docs:
        attached_docs = await _fetch_documents_for_verification(doc["property_verification_id"])
        results.append(
            PropertyVerificationPublicResponse(
                property_verification_id=doc["property_verification_id"],
                property_id=doc.get("property_id"),
                owner_user_id=doc["owner_user_id"],
                verification_type="property_evidence",
                status=doc["status"],
                property_details=doc.get("property_details", {}),
                authority_claim=doc.get("authority_claim", {}),
                documents=attached_docs,
                version=int(doc.get("version", 0)),
                submission_history=doc.get("submission_history", []),
                review_history=doc.get("review_history", []),
                submitted_at=doc.get("submitted_at"),
                reviewed_at=doc.get("reviewed_at"),
                reviewer_id=doc.get("reviewer_id"),
                review_notes=doc.get("review_notes"),
                rejection_reason=doc.get("rejection_reason"),
                requested_additional_information=doc.get("requested_additional_information"),
                created_at=doc["created_at"],
                updated_at=doc["updated_at"],
            )
        )
    return results


async def list_property_verifications_for_review(
    *,
    status_filter: Optional[str] = None,
) -> List[PropertyVerificationPublicResponse]:
    """List property-specific verification submissions for reviewer/admin evaluation."""
    query: Dict[str, Any] = {}
    if status_filter:
        query["status"] = status_filter
    else:
        query["status"] = {"$ne": "draft"}

    prop_vers = mongodb.get_collection("property_verifications")
    docs = await prop_vers.find(query).sort("updated_at", -1).to_list(length=100)
    results: List[PropertyVerificationPublicResponse] = []
    for doc in docs:
        attached_docs = await _fetch_documents_for_verification(doc["property_verification_id"])
        results.append(
            PropertyVerificationPublicResponse(
                property_verification_id=doc["property_verification_id"],
                property_id=doc.get("property_id"),
                owner_user_id=doc["owner_user_id"],
                verification_type="property_evidence",
                status=doc["status"],
                property_details=doc.get("property_details", {}),
                authority_claim=doc.get("authority_claim", {}),
                documents=attached_docs,
                version=int(doc.get("version", 0)),
                submission_history=doc.get("submission_history", []),
                review_history=doc.get("review_history", []),
                submitted_at=doc.get("submitted_at"),
                reviewed_at=doc.get("reviewed_at"),
                reviewer_id=doc.get("reviewer_id"),
                review_notes=doc.get("review_notes"),
                rejection_reason=doc.get("rejection_reason"),
                requested_additional_information=doc.get("requested_additional_information"),
                created_at=doc["created_at"],
                updated_at=doc["updated_at"],
            )
        )
    return results


async def apply_property_verification_review(
    *,
    property_verification_id: str,
    reviewer: UserPublicResponse,
    decision: VerificationReviewDecisionRequest,
) -> PropertyVerificationPublicResponse:
    """Apply a reviewer decision to a property_verifications record (never alters owner_identity)."""
    prop_vers = mongodb.get_collection("property_verifications")
    doc = await prop_vers.find_one({"property_verification_id": property_verification_id})
    if doc is None:
        raise HTTPException(status_code=404, detail="Property verification record not found.")

    if doc["owner_user_id"] == reviewer.user_id:
        raise HTTPException(status_code=403, detail="Reviewers cannot review their own property.")

    current_status = doc["status"]
    now = datetime.now(timezone.utc)

    if decision.action == "start_review":
        if current_status != "submitted":
            raise HTTPException(status_code=409, detail=f"Cannot start review from '{current_status}'.")
        target_status = "under_review"
        reason_or_request = None
    elif decision.action == "approve":
        if current_status not in REVIEWABLE_STATUSES:
            raise HTTPException(status_code=409, detail=f"Cannot approve from '{current_status}'.")
        target_status = "approved"
        reason_or_request = None
    elif decision.action == "reject":
        if current_status not in REVIEWABLE_STATUSES:
            raise HTTPException(status_code=409, detail=f"Cannot reject from '{current_status}'.")
        reason = (decision.rejection_reason or "").strip()
        if len(reason) < 5:
            raise HTTPException(status_code=422, detail="A clear rejection reason (min 5 chars) is required.")
        target_status = "rejected"
        reason_or_request = reason
    elif decision.action == "request_info":
        if current_status not in REVIEWABLE_STATUSES:
            raise HTTPException(status_code=409, detail=f"Cannot request info from '{current_status}'.")
        req_info = (decision.requested_additional_information or "").strip()
        if len(req_info) < 5:
            raise HTTPException(status_code=422, detail="Specify required additional info (min 5 chars).")
        target_status = "additional_information_required"
        reason_or_request = req_info
    else:
        raise HTTPException(status_code=400, detail="Invalid review action.")

    review_entry = {
        "action": target_status,
        "reviewer_id": reviewer.user_id,
        "reviewer_name": reviewer.full_name,
        "reviewed_at": now,
        "review_notes": (decision.review_notes or "").strip() or None,
        "reason_or_request": reason_or_request,
    }

    set_fields: Dict[str, Any] = {
        "status": target_status,
        "reviewer_id": reviewer.user_id,
        "reviewed_at": now,
        "review_notes": (decision.review_notes or "").strip() or None,
        "updated_at": now,
    }
    if target_status == "rejected":
        set_fields["rejection_reason"] = reason_or_request
        set_fields["requested_additional_information"] = None
    elif target_status == "additional_information_required":
        set_fields["requested_additional_information"] = reason_or_request
        set_fields["rejection_reason"] = None
    elif target_status == "approved":
        set_fields["rejection_reason"] = None
        set_fields["requested_additional_information"] = None

    updated = await prop_vers.find_one_and_update(
        {"property_verification_id": property_verification_id},
        {"$set": set_fields, "$push": {"review_history": review_entry}},
        return_document=True,
    )

    try:
        await record_audit_event(
            actor=reviewer,
            action_type="property_verification_reviewed",
            target_type="property_verification",
            target_id=property_verification_id,
            reason_or_summary=f"Property verification updated from {current_status} to {target_status}.",
            metadata={
                "property_id": updated.get("property_id"),
                "new_status": target_status,
            },
        )
    except Exception:
        await prop_vers.update_one(
            {"property_verification_id": property_verification_id},
            {
                "$set": {
                    "status": current_status,
                    "reviewer_id": doc.get("reviewer_id"),
                    "reviewed_at": doc.get("reviewed_at"),
                    "review_notes": doc.get("review_notes"),
                    "rejection_reason": doc.get("rejection_reason"),
                    "requested_additional_information": doc.get("requested_additional_information"),
                    "review_history": doc.get("review_history", []),
                }
            },
        )
        raise

    await record_verification_notification(
        user_id=doc["owner_user_id"],
        verification_id=property_verification_id,
        event_type=f"property_review_{target_status}",
        title=f"Property Verification: {target_status.replace('_', ' ').title()}",
        message=reason_or_request or f"Property '{doc.get('property_details', {}).get('property_title', '')}' status updated to {target_status}.",
    )

    attached_docs = await _fetch_documents_for_verification(property_verification_id)
    return PropertyVerificationPublicResponse(
        property_verification_id=updated["property_verification_id"],
        property_id=updated.get("property_id"),
        owner_user_id=updated["owner_user_id"],
        verification_type="property_evidence",
        status=updated["status"],
        property_details=updated.get("property_details", {}),
        authority_claim=updated.get("authority_claim", {}),
        documents=attached_docs,
        version=int(updated.get("version", 0)),
        submission_history=updated.get("submission_history", []),
        review_history=updated.get("review_history", []),
        submitted_at=updated.get("submitted_at"),
        reviewed_at=updated.get("reviewed_at"),
        reviewer_id=updated.get("reviewer_id"),
        review_notes=updated.get("review_notes"),
        rejection_reason=updated.get("rejection_reason"),
        requested_additional_information=updated.get("requested_additional_information"),
        created_at=updated["created_at"],
        updated_at=updated["updated_at"],
    )

