"""Tenant favorites / saved properties service."""

from datetime import datetime, timezone
from typing import Any, Dict, List
import uuid

from fastapi import HTTPException, status
from pymongo.errors import DuplicateKeyError

from app.database import mongodb
from app.schemas.property import PublicPropertyCardItem
from app.schemas.user import UserPublicResponse
from app.services.property_service import to_public_property_card


async def _ensure_published_property(property_id: str) -> Dict[str, Any]:
    properties = mongodb.get_collection("properties")
    doc = await properties.find_one(
        {
            "property_id": property_id,
            "listing_status": "published",
            "publication_status": "published",
        }
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Published property listing not found.",
        )
    return doc


async def add_favorite(
    *,
    property_id: str,
    current_user: UserPublicResponse,
) -> Dict[str, Any]:
    """Save an eligible published property to the authenticated tenant's favorites."""
    if current_user.role != "tenant":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Tenant accounts can save favorite properties.",
        )

    await _ensure_published_property(property_id)

    favorites = mongodb.get_collection("favorites")
    now = datetime.now(timezone.utc)
    try:
        await favorites.update_one(
            {"user_id": current_user.user_id, "property_id": property_id},
            {
                "$setOnInsert": {
                    "favorite_id": str(uuid.uuid4()),
                    "user_id": current_user.user_id,
                    "property_id": property_id,
                    "created_at": now,
                }
            },
            upsert=True,
        )
    except DuplicateKeyError:
        pass

    return {"message": "Property saved to favorites.", "property_id": property_id, "is_favorited": True}


async def remove_favorite(
    *,
    property_id: str,
    current_user: UserPublicResponse,
) -> Dict[str, Any]:
    """Remove a property from the authenticated tenant's favorites."""
    if current_user.role != "tenant":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Tenant accounts can manage saved properties.",
        )

    favorites = mongodb.get_collection("favorites")
    await favorites.delete_one(
        {"user_id": current_user.user_id, "property_id": property_id}
    )
    return {"message": "Property removed from favorites.", "property_id": property_id, "is_favorited": False}


async def list_favorite_ids(current_user: UserPublicResponse) -> List[str]:
    """Return all saved property_ids for the authenticated tenant."""
    if current_user.role != "tenant":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Tenant accounts can view saved properties.",
        )

    favorites = mongodb.get_collection("favorites")
    docs = (
        await favorites.find({"user_id": current_user.user_id}, {"property_id": 1})
        .sort("created_at", -1)
        .to_list(length=200)
    )
    return [d["property_id"] for d in docs]


async def list_favorite_properties(
    current_user: UserPublicResponse,
) -> Dict[str, Any]:
    """Return full safe public cards for the authenticated tenant's saved published properties."""
    if current_user.role != "tenant":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Tenant accounts can view saved properties.",
        )

    favorites = mongodb.get_collection("favorites")
    fav_docs = (
        await favorites.find({"user_id": current_user.user_id})
        .sort("created_at", -1)
        .to_list(length=100)
    )
    if not fav_docs:
        return {"items": [], "total": 0}

    ordered_ids = [f["property_id"] for f in fav_docs]
    properties = mongodb.get_collection("properties")
    prop_docs = await properties.find(
        {
            "property_id": {"$in": ordered_ids},
            "listing_status": "published",
            "publication_status": "published",
        }
    ).to_list(length=100)
    prop_map = {p["property_id"]: p for p in prop_docs}

    items: List[PublicPropertyCardItem] = []
    for pid in ordered_ids:
        pdoc = prop_map.get(pid)
        if pdoc is not None:
            items.append(await to_public_property_card(pdoc))

    return {"items": items, "total": len(items)}

