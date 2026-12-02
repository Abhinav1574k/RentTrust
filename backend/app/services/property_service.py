"""Property listing management, image lifecycle, publication eligibility, and verification integration."""

from datetime import datetime, timezone
import math
import re
from typing import Any, Dict, List, Optional, Tuple
import uuid

from fastapi import HTTPException, UploadFile, status

from app.core.config import get_settings
from app.database import mongodb
from app.models.property import build_property_document, build_property_image_record
from app.models.verification import (
    build_document_metadata_record,
    build_property_verification_record,
)
from app.schemas.property import (
    OwnerPropertyListResponse,
    OwnerPropertySummaryStats,
    PropertyCreateRequest,
    PropertyImagePublic,
    PropertyPublicResponse,
    PropertyUpdateRequest,
    PropertyVerificationSubmitRequest,
    PublicLocationSuggestion,
    PublicPropertyCardItem,
    PublicPropertyDetailResponse,
    PublicPropertyDiscoveryResponse,
    PublicationEligibility,
)
from app.schemas.user import UserPublicResponse
from app.schemas.verification import (
    DocumentMetadataPublic,
    PropertyVerificationPublicResponse,
)
from app.services.image_storage_service import (
    get_property_image_storage,
    validate_and_read_property_image,
)
from app.services.notification_service import (
    record_admin_notification,
    record_verification_notification,
)
from app.services.storage_service import get_document_storage, validate_and_read_upload
from app.services.verification_service import _fetch_documents_for_verification


def _build_image_public(img: Dict[str, Any]) -> PropertyImagePublic:
    settings = get_settings()
    url = img.get("external_url") or (
        f"{settings.API_PREFIX}/properties/{img['property_id']}/images/{img['image_id']}"
    )
    return PropertyImagePublic(
        image_id=img["image_id"],
        property_id=img["property_id"],
        original_filename=img["original_filename"],
        mime_type=img["mime_type"],
        file_size=img["file_size"],
        is_primary=bool(img.get("is_primary", False)),
        url=url,
        uploaded_at=img["uploaded_at"],
    )


async def _get_owner_and_property_verification_statuses(
    owner_id: str,
    property_verification_id: Optional[str],
) -> Tuple[Optional[str], str, str]:
    """Fetch authoritative owner and property verification statuses from MongoDB."""
    verifications = mongodb.get_collection("verifications")
    owner_ver = await verifications.find_one(
        {"user_id": owner_id, "verification_type": "owner_identity"},
        {"verification_id": 1, "status": 1},
    )
    owner_ref = owner_ver["verification_id"] if owner_ver else None
    owner_status = owner_ver["status"] if owner_ver else "not_started"

    prop_status = "not_started"
    if property_verification_id:
        prop_vers = mongodb.get_collection("property_verifications")
        p_ver = await prop_vers.find_one(
            {"property_verification_id": property_verification_id},
            {"status": 1},
        )
        if p_ver:
            prop_status = p_ver["status"]

    return owner_ref, owner_status, prop_status


def _evaluate_publication_eligibility(
    prop_doc: Dict[str, Any],
    owner_status: str,
    property_status: str,
) -> PublicationEligibility:
    """Compute backend publication eligibility according to RentTrust verification policy."""
    settings = get_settings()
    missing: List[str] = []

    if not prop_doc.get("title") or len(prop_doc.get("description", "").strip()) < 20:
        missing.append("Property description must be at least 20 characters before publishing.")

    if len(prop_doc.get("images", [])) == 0:
        missing.append("Upload at least 1 property photo before publishing.")

    if settings.REQUIRE_VERIFIED_OWNER_TO_PUBLISH and owner_status != "approved":
        missing.append(
            f"Owner identity verification must be approved (current: {owner_status.replace('_', ' ')})."
        )

    if settings.REQUIRE_VERIFIED_PROPERTY_TO_PUBLISH and property_status != "approved":
        missing.append(
            f"Property verification must be approved (current: {property_status.replace('_', ' ')})."
        )

    policy_parts = []
    if settings.REQUIRE_VERIFIED_OWNER_TO_PUBLISH:
        policy_parts.append("Verified Owner")
    if settings.REQUIRE_VERIFIED_PROPERTY_TO_PUBLISH:
        policy_parts.append("Verified Property Evidence")
    policy_summary = (
        "Publication requires: " + " + ".join(policy_parts)
        if policy_parts
        else "Listing completeness check only."
    )

    return PublicationEligibility(
        eligible=len(missing) == 0,
        owner_verification_status=owner_status,
        property_verification_status=property_status,
        missing_requirements=missing,
        policy_summary=policy_summary,
    )


async def _to_property_response(doc: Dict[str, Any]) -> PropertyPublicResponse:
    owner_ref, owner_status, prop_status = await _get_owner_and_property_verification_statuses(
        doc["owner_id"],
        doc.get("property_verification_id"),
    )
    eligibility = _evaluate_publication_eligibility(doc, owner_status, prop_status)

    return PropertyPublicResponse(
        property_id=doc["property_id"],
        owner_id=doc["owner_id"],
        title=doc["title"],
        description=doc.get("description", ""),
        property_type=doc["property_type"],
        listing_type=doc.get("listing_type", "rent"),
        rent_amount=doc["rent_amount"],
        security_deposit=doc["security_deposit"],
        maintenance_charges=doc.get("maintenance_charges"),
        address=doc["address"],
        locality=doc["locality"],
        city=doc["city"],
        state=doc["state"],
        postal_code=doc["postal_code"],
        location_coordinates=doc.get("location_coordinates"),
        bedrooms=doc["bedrooms"],
        bathrooms=doc["bathrooms"],
        balconies=doc.get("balconies"),
        area=doc["area"],
        area_unit=doc.get("area_unit", "sq_ft"),
        furnishing_status=doc["furnishing_status"],
        availability_date=doc.get("availability_date"),
        is_available_immediately=bool(doc.get("is_available_immediately", False)),
        amenities=doc.get("amenities", []),
        preferred_tenant=doc.get("preferred_tenant", ["any"]),
        pets_allowed=doc.get("pets_allowed"),
        images=[_build_image_public(i) for i in doc.get("images", [])],
        owner_verification_reference=doc.get("owner_verification_reference") or owner_ref,
        property_verification_id=doc.get("property_verification_id"),
        owner_verification_status=owner_status,
        property_verification_status=prop_status,
        listing_status=doc["listing_status"],
        publication_status=doc["publication_status"],
        publication_eligibility=eligibility,
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


async def _get_owned_property_or_403(property_id: str, owner_id: str) -> Dict[str, Any]:
    properties = mongodb.get_collection("properties")
    doc = await properties.find_one({"property_id": property_id})
    if doc is None or doc.get("listing_status") == "archived":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Property listing not found.")
    if doc["owner_id"] != owner_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access or modify this property listing.",
        )
    return doc


async def create_property_listing(
    *,
    current_user: UserPublicResponse,
    payload: PropertyCreateRequest,
) -> PropertyPublicResponse:
    """Create a draft property listing and link a dedicated property_verification record."""
    if current_user.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Property Owner accounts can create property listings.",
        )

    property_id = str(uuid.uuid4())
    verifications = mongodb.get_collection("verifications")
    owner_ver = await verifications.find_one(
        {"user_id": current_user.user_id, "verification_type": "owner_identity"},
        {"verification_id": 1},
    )
    owner_ver_ref = owner_ver["verification_id"] if owner_ver else None

    # Reuse/create linked property verification foundation record
    prop_ver_record = build_property_verification_record(
        owner_user_id=current_user.user_id,
        property_id=property_id,
        property_details={
            "property_title": payload.title,
            "address_line1": payload.address,
            "locality": payload.locality,
            "city": payload.city,
            "state": payload.state,
            "postal_code": payload.postal_code,
        },
        authority_claim={
            "authority_basis": "sole_owner",
            "notes": None,
        },
    )
    prop_vers = mongodb.get_collection("property_verifications")
    await prop_vers.insert_one(prop_ver_record)

    fields = payload.model_dump(mode="json")
    prop_doc = build_property_document(
        owner_id=current_user.user_id,
        property_id=property_id,
        property_verification_id=prop_ver_record["property_verification_id"],
        owner_verification_reference=owner_ver_ref,
        fields=fields,
    )

    properties = mongodb.get_collection("properties")
    await properties.insert_one(prop_doc)
    return await _to_property_response(prop_doc)


async def list_owner_properties(current_user: UserPublicResponse) -> OwnerPropertyListResponse:
    """Return all non-archived listings belonging to the authenticated owner with computed stats."""
    if current_user.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Property Owner accounts can manage listings.",
        )

    properties = mongodb.get_collection("properties")
    docs = (
        await properties.find(
            {"owner_id": current_user.user_id, "listing_status": {"$ne": "archived"}}
        )
        .sort("updated_at", -1)
        .to_list(length=100)
    )

    items = [await _to_property_response(doc) for doc in docs]
    stats = OwnerPropertySummaryStats(
        total=len(items),
        drafts=sum(1 for i in items if i.listing_status == "draft"),
        published=sum(1 for i in items if i.listing_status == "published"),
        pending_review=sum(1 for i in items if i.listing_status == "pending_review"),
        inactive_or_rented=sum(
            1 for i in items if i.listing_status in {"inactive", "rented"}
        ),
        property_verified=sum(
            1 for i in items if i.property_verification_status == "approved"
        ),
    )
    return OwnerPropertyListResponse(stats=stats, items=items)


async def get_property_for_viewer(
    *,
    property_id: str,
    current_user: UserPublicResponse,
) -> PropertyPublicResponse:
    """Allow listing owner or reviewer/admin to inspect full property details."""
    properties = mongodb.get_collection("properties")
    doc = await properties.find_one({"property_id": property_id})
    if doc is None or doc.get("listing_status") == "archived":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Property listing not found.")

    is_owner = doc["owner_id"] == current_user.user_id
    is_reviewer = current_user.role in {"reviewer", "admin"}
    if not (is_owner or is_reviewer):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to inspect this property listing.",
        )

    return await _to_property_response(doc)


async def update_property_listing(
    *,
    property_id: str,
    current_user: UserPublicResponse,
    payload: PropertyUpdateRequest,
) -> PropertyPublicResponse:
    """Update an owner's property listing fields safely."""
    doc = await _get_owned_property_or_403(property_id, current_user.user_id)

    updates = payload.model_dump(exclude_unset=True, mode="json")
    if not updates:
        return await _to_property_response(doc)

    # Keep publication_status consistent if listing_status transitions to draft/inactive/rented
    if "listing_status" in updates:
        if updates["listing_status"] in {"draft", "inactive", "rented"}:
            updates["publication_status"] = "unpublished"

    updates["updated_at"] = datetime.now(timezone.utc)

    properties = mongodb.get_collection("properties")
    updated = await properties.find_one_and_update(
        {"property_id": property_id, "owner_id": current_user.user_id},
        {"$set": updates},
        return_document=True,
    )

    # Sync basic identifying details to linked property_verification if still in editable status
    if doc.get("property_verification_id"):
        prop_vers = mongodb.get_collection("property_verifications")
        await prop_vers.update_one(
            {
                "property_verification_id": doc["property_verification_id"],
                "status": {"$in": ["draft", "additional_information_required", "rejected"]},
            },
            {
                "$set": {
                    "property_details": {
                        "property_title": updated["title"],
                        "address_line1": updated["address"],
                        "locality": updated["locality"],
                        "city": updated["city"],
                        "state": updated["state"],
                        "postal_code": updated["postal_code"],
                    },
                    "updated_at": updates["updated_at"],
                }
            },
        )

    return await _to_property_response(updated)


async def archive_property_listing(
    *,
    property_id: str,
    current_user: UserPublicResponse,
) -> None:
    """Soft-archive a listing so verification/audit history remains intact."""
    await _get_owned_property_or_403(property_id, current_user.user_id)
    now = datetime.now(timezone.utc)
    properties = mongodb.get_collection("properties")
    await properties.update_one(
        {"property_id": property_id, "owner_id": current_user.user_id},
        {
            "$set": {
                "listing_status": "archived",
                "publication_status": "unpublished",
                "updated_at": now,
            }
        },
    )


async def upload_property_image(
    *,
    property_id: str,
    current_user: UserPublicResponse,
    file: UploadFile,
) -> PropertyImagePublic:
    """Validate and upload a property photo for an owned listing."""
    doc = await _get_owned_property_or_403(property_id, current_user.user_id)
    settings = get_settings()
    existing_images = doc.get("images", [])
    if len(existing_images) >= settings.MAX_PROPERTY_IMAGES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Maximum of {settings.MAX_PROPERTY_IMAGES} images allowed per property.",
        )

    content, detected_mime, safe_name, size = await validate_and_read_property_image(file)
    storage = get_property_image_storage()
    storage_identifier, external_url = await storage.save_image(
        property_id=property_id,
        content=content,
        mime_type=detected_mime,
    )

    image_record = build_property_image_record(
        property_id=property_id,
        original_filename=safe_name,
        storage_identifier=storage_identifier,
        storage_backend=storage.backend_name,
        external_url=external_url,
        mime_type=detected_mime,
        file_size=size,
        is_primary=len(existing_images) == 0,
    )

    properties = mongodb.get_collection("properties")
    await properties.update_one(
        {"property_id": property_id, "owner_id": current_user.user_id},
        {
            "$push": {"images": image_record},
            "$set": {"updated_at": datetime.now(timezone.utc)},
        },
    )
    return _build_image_public(image_record)


async def delete_property_image(
    *,
    property_id: str,
    image_id: str,
    current_user: UserPublicResponse,
) -> None:
    """Delete an image from an owned property listing."""
    doc = await _get_owned_property_or_403(property_id, current_user.user_id)
    images = doc.get("images", [])
    target = next((img for img in images if img["image_id"] == image_id), None)
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Property image not found.")

    storage = get_property_image_storage()
    await storage.delete_image(storage_identifier=target["storage_identifier"])

    remaining = [img for img in images if img["image_id"] != image_id]
    if remaining and not any(img.get("is_primary") for img in remaining):
        remaining[0]["is_primary"] = True

    properties = mongodb.get_collection("properties")
    await properties.update_one(
        {"property_id": property_id, "owner_id": current_user.user_id},
        {"$set": {"images": remaining, "updated_at": datetime.now(timezone.utc)}},
    )


async def read_property_image_content(
    *,
    property_id: str,
    image_id: str,
    current_user: Optional[UserPublicResponse],
) -> Tuple[bytes, str, str]:
    """Serve property image: public for published listings, owner/reviewer-only otherwise."""
    properties = mongodb.get_collection("properties")
    doc = await properties.find_one({"property_id": property_id})
    if doc is None or doc.get("listing_status") == "archived":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Property not found.")

    is_published = (
        doc.get("listing_status") == "published"
        and doc.get("publication_status") == "published"
        and doc.get("moderation_status") not in {"hidden", "suspended"}
    )
    if not is_published:
        if current_user is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
        is_owner = doc["owner_id"] == current_user.user_id
        is_reviewer = current_user.role in {"reviewer", "admin"}
        if not (is_owner or is_reviewer):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Images for unpublished listings are restricted to the owner and reviewers.",
            )

    target = next((img for img in doc.get("images", []) if img["image_id"] == image_id), None)
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Property image not found.")

    storage = get_property_image_storage()
    content = await storage.read_image(storage_identifier=target["storage_identifier"])
    return content, target["mime_type"], target["original_filename"]


async def submit_property_for_publication(
    *,
    property_id: str,
    current_user: UserPublicResponse,
) -> PropertyPublicResponse:
    """Enforce publication eligibility rules server-side before publishing a listing."""
    doc = await _get_owned_property_or_403(property_id, current_user.user_id)
    if doc.get("moderation_status") in {"hidden", "suspended"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "This listing is currently moderated by a RentTrust administrator "
                "and cannot be published until restored."
            ),
        )
    if doc["listing_status"] == "published":
        return await _to_property_response(doc)

    _, owner_status, prop_status = await _get_owner_and_property_verification_statuses(
        doc["owner_id"],
        doc.get("property_verification_id"),
    )
    eligibility = _evaluate_publication_eligibility(doc, owner_status, prop_status)

    if not eligibility.eligible:
        now = datetime.now(timezone.utc)
        properties = mongodb.get_collection("properties")
        await properties.update_one(
            {"property_id": property_id},
            {
                "$set": {
                    "publication_status": "blocked",
                    "publication_blockers": eligibility.missing_requirements,
                    "updated_at": now,
                }
            },
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Publication blocked: " + " ".join(eligibility.missing_requirements),
        )

    now = datetime.now(timezone.utc)
    properties = mongodb.get_collection("properties")
    updated = await properties.find_one_and_update(
        {"property_id": property_id, "owner_id": current_user.user_id},
        {
            "$set": {
                "listing_status": "published",
                "publication_status": "published",
                "publication_blockers": [],
                "updated_at": now,
            }
        },
        return_document=True,
    )
    return await _to_property_response(updated)


async def deactivate_property_listing(
    *,
    property_id: str,
    current_user: UserPublicResponse,
) -> PropertyPublicResponse:
    """Deactivate an owner's listing."""
    await _get_owned_property_or_403(property_id, current_user.user_id)
    now = datetime.now(timezone.utc)
    properties = mongodb.get_collection("properties")
    updated = await properties.find_one_and_update(
        {"property_id": property_id, "owner_id": current_user.user_id},
        {
            "$set": {
                "listing_status": "inactive",
                "publication_status": "unpublished",
                "updated_at": now,
            }
        },
        return_document=True,
    )
    return await _to_property_response(updated)


async def reactivate_property_listing(
    *,
    property_id: str,
    current_user: UserPublicResponse,
) -> PropertyPublicResponse:
    """Reactivate an inactive or rented listing after re-verifying publication eligibility."""
    doc = await _get_owned_property_or_403(property_id, current_user.user_id)
    if doc["listing_status"] not in {"inactive", "rented"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only inactive or rented listings can be reactivated (current: '{doc['listing_status']}').",
        )
    return await submit_property_for_publication(
        property_id=property_id,
        current_user=current_user,
    )


async def get_property_verification_bundle(
    *,
    property_id: str,
    current_user: UserPublicResponse,
) -> Dict[str, Any]:
    """Return owner verification status, linked property verification record, and eligibility."""
    prop = await get_property_for_viewer(property_id=property_id, current_user=current_user)
    prop_vers = mongodb.get_collection("property_verifications")
    p_doc = await prop_vers.find_one({"property_verification_id": prop.property_verification_id})
    p_ver_resp = None
    if p_doc:
        docs = await _fetch_documents_for_verification(p_doc["property_verification_id"])
        p_ver_resp = PropertyVerificationPublicResponse(
            property_verification_id=p_doc["property_verification_id"],
            property_id=p_doc.get("property_id"),
            owner_user_id=p_doc["owner_user_id"],
            verification_type="property_evidence",
            status=p_doc["status"],
            property_details=p_doc.get("property_details", {}),
            authority_claim=p_doc.get("authority_claim", {}),
            documents=docs,
            version=int(p_doc.get("version", 0)),
            submission_history=p_doc.get("submission_history", []),
            review_history=p_doc.get("review_history", []),
            submitted_at=p_doc.get("submitted_at"),
            reviewed_at=p_doc.get("reviewed_at"),
            reviewer_id=p_doc.get("reviewer_id"),
            review_notes=p_doc.get("review_notes"),
            rejection_reason=p_doc.get("rejection_reason"),
            requested_additional_information=p_doc.get("requested_additional_information"),
            created_at=p_doc["created_at"],
            updated_at=p_doc["updated_at"],
        )

    return {
        "property_id": prop.property_id,
        "owner_verification_status": prop.owner_verification_status,
        "property_verification_status": prop.property_verification_status,
        "publication_eligibility": prop.publication_eligibility,
        "property_verification": p_ver_resp,
    }


async def upload_property_verification_evidence(
    *,
    property_id: str,
    current_user: UserPublicResponse,
    document_type: str,
    file: UploadFile,
) -> DocumentMetadataPublic:
    """Upload private ownership/authority evidence for a property's linked verification record."""
    prop_doc = await _get_owned_property_or_403(property_id, current_user.user_id)
    pver_id = prop_doc.get("property_verification_id")
    if not pver_id:
        raise HTTPException(status_code=404, detail="Linked property verification record missing.")

    prop_vers = mongodb.get_collection("property_verifications")
    pver = await prop_vers.find_one({"property_verification_id": pver_id})
    if pver is None:
        raise HTTPException(status_code=404, detail="Linked property verification record not found.")

    if pver["status"] not in {"draft", "additional_information_required", "rejected"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot upload property verification evidence while status is '{pver['status']}'.",
        )

    content, detected_mime, safe_name, size = await validate_and_read_upload(file)
    storage = get_document_storage()
    storage_identifier = await storage.save_document(
        verification_id=pver_id,
        content=content,
        mime_type=detected_mime,
    )

    meta_doc = build_document_metadata_record(
        verification_id=pver_id,
        user_id=current_user.user_id,
        document_type=document_type.strip()[:60] or "property_authority_evidence",
        original_filename=safe_name,
        storage_identifier=storage_identifier,
        storage_backend=storage.backend_name,
        mime_type=detected_mime,
        file_size=size,
    )
    vdocs = mongodb.get_collection("verification_documents")
    await vdocs.insert_one(meta_doc)

    await prop_vers.update_one(
        {"property_verification_id": pver_id},
        {
            "$addToSet": {"document_ids": meta_doc["document_id"]},
            "$set": {"updated_at": datetime.now(timezone.utc)},
        },
    )

    return DocumentMetadataPublic(
        document_id=meta_doc["document_id"],
        verification_id=meta_doc["verification_id"],
        document_type=meta_doc["document_type"],
        original_filename=meta_doc["original_filename"],
        upload_timestamp=meta_doc["upload_timestamp"],
        mime_type=meta_doc["mime_type"],
        file_size=meta_doc["file_size"],
        upload_status=meta_doc["upload_status"],
    )


async def submit_property_verification_for_review(
    *,
    property_id: str,
    current_user: UserPublicResponse,
    payload: PropertyVerificationSubmitRequest,
) -> PropertyVerificationPublicResponse:
    """Submit a property's linked verification record with private evidence for reviewer evaluation."""
    prop_doc = await _get_owned_property_or_403(property_id, current_user.user_id)
    pver_id = prop_doc.get("property_verification_id")
    prop_vers = mongodb.get_collection("property_verifications")
    pver = await prop_vers.find_one({"property_verification_id": pver_id})
    if pver is None:
        raise HTTPException(status_code=404, detail="Property verification record not found.")

    if pver["status"] not in {"draft", "additional_information_required", "rejected"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Property verification cannot be submitted from status '{pver['status']}'.",
        )

    if not payload.consent_accepted:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Consent declaration is required before submitting property verification.",
        )

    docs = await _fetch_documents_for_verification(pver_id)
    if len(docs) == 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Upload at least one property ownership/authority evidence file before submitting.",
        )

    now = datetime.now(timezone.utc)
    next_version = int(pver.get("version", 0)) + 1
    history_entry = {
        "version": next_version,
        "submitted_at": now,
        "document_count": len(docs),
        "note": (
            "Resubmitted property evidence" if next_version > 1 else "Initial property evidence submission"
        ),
    }

    updated = await prop_vers.find_one_and_update(
        {"property_verification_id": pver_id},
        {
            "$set": {
                "status": "submitted",
                "authority_claim": {
                    "authority_basis": payload.authority_basis,
                    "notes": (payload.notes or "").strip() or None,
                },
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

    await record_verification_notification(
        user_id=current_user.user_id,
        verification_id=pver_id,
        event_type="property_verification_submitted",
        title="Property Verification Submitted",
        message=f"Evidence for '{prop_doc['title']}' (v{next_version}) is queued for review.",
    )
    await record_admin_notification(
        event_type="property_verification_pending",
        target_type="property_verification",
        target_id=pver_id,
        title="New Pending Property Verification",
        message=f"Evidence submitted for '{prop_doc['title']}' (v{next_version}).",
    )

    return PropertyVerificationPublicResponse(
        property_verification_id=updated["property_verification_id"],
        property_id=updated.get("property_id"),
        owner_user_id=updated["owner_user_id"],
        verification_type="property_evidence",
        status=updated["status"],
        property_details=updated.get("property_details", {}),
        authority_claim=updated.get("authority_claim", {}),
        documents=docs,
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


# ---------------------------------------------------------------------------
# Phase 5: Public Property Discovery & Safe Detail Queries
# ---------------------------------------------------------------------------


def _public_base_query() -> Dict[str, Any]:
    return {
        "listing_status": "published",
        "publication_status": "published",
        "moderation_status": {"$nin": ["hidden", "suspended"]},
    }


async def to_public_property_card(doc: Dict[str, Any]) -> PublicPropertyCardItem:
    """Map a published MongoDB property document into a safe public card schema."""
    _, owner_status, prop_status = await _get_owner_and_property_verification_statuses(
        doc["owner_id"],
        doc.get("property_verification_id"),
    )
    images = [_build_image_public(i) for i in doc.get("images", [])]
    primary = next((img.url for img in images if img.is_primary), images[0].url if images else None)

    return PublicPropertyCardItem(
        property_id=doc["property_id"],
        title=doc["title"],
        property_type=doc["property_type"],
        listing_type=doc.get("listing_type", "rent"),
        rent_amount=doc["rent_amount"],
        security_deposit=doc["security_deposit"],
        locality=doc["locality"],
        city=doc["city"],
        state=doc["state"],
        location_coordinates=doc.get("location_coordinates"),
        bedrooms=doc["bedrooms"],
        bathrooms=doc["bathrooms"],
        area=doc["area"],
        area_unit=doc.get("area_unit", "sq_ft"),
        furnishing_status=doc["furnishing_status"],
        availability_date=doc.get("availability_date"),
        is_available_immediately=bool(doc.get("is_available_immediately", False)),
        amenities=doc.get("amenities", []),
        primary_image_url=primary,
        images=images,
        owner_verification_status=owner_status,
        property_verification_status=prop_status,
        created_at=doc["created_at"],
    )


async def discover_public_properties(
    *,
    q: Optional[str] = None,
    city: Optional[str] = None,
    locality: Optional[str] = None,
    property_type: Optional[str] = None,
    min_rent: Optional[int] = None,
    max_rent: Optional[int] = None,
    bedrooms: Optional[int] = None,
    min_bedrooms: Optional[int] = None,
    bathrooms: Optional[int] = None,
    furnishing_status: Optional[str] = None,
    amenities: Optional[List[str]] = None,
    available_immediately: Optional[bool] = None,
    sort_by: str = "newest",
    page: int = 1,
    page_size: int = 9,
) -> PublicPropertyDiscoveryResponse:
    """Server-side filtered, sorted, paginated discovery over eligible published listings."""
    if min_rent is not None and max_rent is not None and min_rent > max_rent:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Minimum rent cannot exceed maximum rent.",
        )

    query: Dict[str, Any] = _public_base_query()
    and_clauses: List[Dict[str, Any]] = []

    if q and q.strip():
        escaped_q = re.escape(q.strip()[:100])
        regex_q = {"$regex": escaped_q, "$options": "i"}
        and_clauses.append(
            {
                "$or": [
                    {"title": regex_q},
                    {"description": regex_q},
                    {"city": regex_q},
                    {"locality": regex_q},
                    {"address": regex_q},
                ]
            }
        )

    if city and city.strip():
        and_clauses.append({"city": {"$regex": re.escape(city.strip()[:80]), "$options": "i"}})

    if locality and locality.strip():
        and_clauses.append(
            {"locality": {"$regex": re.escape(locality.strip()[:100]), "$options": "i"}}
        )

    if property_type:
        query["property_type"] = property_type

    if min_rent is not None or max_rent is not None:
        rent_filter: Dict[str, Any] = {}
        if min_rent is not None:
            rent_filter["$gte"] = min_rent
        if max_rent is not None:
            rent_filter["$lte"] = max_rent
        query["rent_amount"] = rent_filter

    if bedrooms is not None:
        query["bedrooms"] = bedrooms
    elif min_bedrooms is not None:
        query["bedrooms"] = {"$gte": min_bedrooms}

    if bathrooms is not None:
        query["bathrooms"] = {"$gte": bathrooms}

    if furnishing_status:
        query["furnishing_status"] = furnishing_status

    if available_immediately is True:
        query["is_available_immediately"] = True

    if amenities:
        cleaned_amenities = [a.strip() for a in amenities if a and a.strip()]
        for item in cleaned_amenities:
            and_clauses.append(
                {"amenities": {"$regex": f"^{re.escape(item[:40])}$", "$options": "i"}}
            )

    if and_clauses:
        query["$and"] = and_clauses

    sort_spec = [("created_at", -1)]
    if sort_by == "rent_asc":
        sort_spec = [("rent_amount", 1), ("created_at", -1)]
    elif sort_by == "rent_desc":
        sort_spec = [("rent_amount", -1), ("created_at", -1)]

    properties = mongodb.get_collection("properties")
    total = await properties.count_documents(query)
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    skip = (page - 1) * page_size

    docs = await properties.find(query).sort(sort_spec).skip(skip).limit(page_size).to_list(length=page_size)
    items = [await to_public_property_card(doc) for doc in docs]

    return PublicPropertyDiscoveryResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


async def get_public_property_detail(property_id: str) -> PublicPropertyDetailResponse:
    """Retrieve safe public details for a single published property listing."""
    properties = mongodb.get_collection("properties")
    doc = await properties.find_one({"property_id": property_id, **_public_base_query()})
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Published property listing not found.",
        )

    _, owner_status, prop_status = await _get_owner_and_property_verification_statuses(
        doc["owner_id"],
        doc.get("property_verification_id"),
    )

    users = mongodb.get_collection("users")
    owner_doc = await users.find_one({"user_id": doc["owner_id"]}, {"full_name": 1})
    owner_display_name = owner_doc["full_name"] if owner_doc else "Property Owner"

    return PublicPropertyDetailResponse(
        property_id=doc["property_id"],
        title=doc["title"],
        description=doc.get("description", ""),
        property_type=doc["property_type"],
        listing_type=doc.get("listing_type", "rent"),
        rent_amount=doc["rent_amount"],
        security_deposit=doc["security_deposit"],
        maintenance_charges=doc.get("maintenance_charges"),
        locality=doc["locality"],
        city=doc["city"],
        state=doc["state"],
        postal_code=doc["postal_code"],
        location_coordinates=doc.get("location_coordinates"),
        bedrooms=doc["bedrooms"],
        bathrooms=doc["bathrooms"],
        balconies=doc.get("balconies"),
        area=doc["area"],
        area_unit=doc.get("area_unit", "sq_ft"),
        furnishing_status=doc["furnishing_status"],
        availability_date=doc.get("availability_date"),
        is_available_immediately=bool(doc.get("is_available_immediately", False)),
        amenities=doc.get("amenities", []),
        preferred_tenant=doc.get("preferred_tenant", ["any"]),
        pets_allowed=doc.get("pets_allowed"),
        images=[_build_image_public(i) for i in doc.get("images", [])],
        owner_display_name=owner_display_name,
        owner_verification_status=owner_status,
        property_verification_status=prop_status,
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


async def list_public_locations(limit: int = 25) -> List[PublicLocationSuggestion]:
    """Return distinct city/locality counts from currently published listings."""
    properties = mongodb.get_collection("properties")
    pipeline = [
        {"$match": _public_base_query()},
        {"$group": {"_id": {"city": "$city", "locality": "$locality"}, "count": {"$sum": 1}}},
        {"$sort": {"count": -1, "_id.city": 1}},
        {"$limit": limit},
    ]
    cursor = await properties.aggregate(pipeline)
    rows = await cursor.to_list(length=limit)
    return [
        PublicLocationSuggestion(
            city=row["_id"]["city"],
            locality=row["_id"]["locality"],
            count=row["count"],
        )
        for row in rows
        if row.get("_id", {}).get("city")
    ]

