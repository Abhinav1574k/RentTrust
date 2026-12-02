"""MongoDB property listing document builder."""

from datetime import datetime, timezone
from typing import Any, Dict, Optional
import uuid


def build_property_document(
    *,
    owner_id: str,
    property_id: str,
    property_verification_id: str,
    owner_verification_reference: Optional[str],
    fields: Dict[str, Any],
) -> Dict[str, Any]:
    """Construct a property listing document for MongoDB insertion."""
    now = datetime.now(timezone.utc)
    return {
        "property_id": property_id,
        "owner_id": owner_id,
        "title": fields["title"],
        "description": fields.get("description", ""),
        "property_type": fields["property_type"],
        "listing_type": "rent",
        "rent_amount": fields["rent_amount"],
        "security_deposit": fields["security_deposit"],
        "maintenance_charges": fields.get("maintenance_charges"),
        "address": fields["address"],
        "locality": fields["locality"],
        "city": fields["city"],
        "state": fields["state"],
        "postal_code": fields["postal_code"],
        "location_coordinates": fields.get("location_coordinates"),
        "bedrooms": fields["bedrooms"],
        "bathrooms": fields["bathrooms"],
        "balconies": fields.get("balconies"),
        "area": fields["area"],
        "area_unit": fields.get("area_unit", "sq_ft"),
        "furnishing_status": fields["furnishing_status"],
        "availability_date": fields.get("availability_date"),
        "is_available_immediately": bool(fields.get("is_available_immediately", False)),
        "amenities": fields.get("amenities", []),
        "preferred_tenant": fields.get("preferred_tenant", ["any"]),
        "pets_allowed": fields.get("pets_allowed"),
        "images": [],
        "owner_verification_reference": owner_verification_reference,
        "property_verification_id": property_verification_id,
        "listing_status": "draft",
        "publication_status": "unpublished",
        "publication_blockers": [],
        "created_at": now,
        "updated_at": now,
    }


def build_property_image_record(
    *,
    property_id: str,
    original_filename: str,
    storage_identifier: str,
    storage_backend: str,
    external_url: Optional[str],
    mime_type: str,
    file_size: int,
    is_primary: bool,
) -> Dict[str, Any]:
    """Create metadata record for an uploaded property listing image."""
    image_id = str(uuid.uuid4())
    return {
        "image_id": image_id,
        "property_id": property_id,
        "original_filename": original_filename,
        "storage_identifier": storage_identifier,
        "storage_backend": storage_backend,
        "external_url": external_url,
        "mime_type": mime_type,
        "file_size": file_size,
        "is_primary": is_primary,
        "uploaded_at": datetime.now(timezone.utc),
    }

