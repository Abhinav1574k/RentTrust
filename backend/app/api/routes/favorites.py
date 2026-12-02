"""Authenticated tenant favorites / saved properties routes."""

from typing import Any, Dict

from fastapi import APIRouter, Depends

from app.api.dependencies import require_role
from app.schemas.user import UserPublicResponse
from app.services.favorite_service import (
    add_favorite,
    list_favorite_ids,
    list_favorite_properties,
    remove_favorite,
)

router = APIRouter(prefix="/favorites", tags=["Favorites"])


@router.get(
    "",
    summary="List authenticated tenant's saved published properties",
)
async def get_favorites_endpoint(
    current_user: UserPublicResponse = Depends(require_role("tenant")),
) -> Dict[str, Any]:
    return await list_favorite_properties(current_user)


@router.get(
    "/ids",
    summary="List authenticated tenant's saved property IDs",
)
async def get_favorite_ids_endpoint(
    current_user: UserPublicResponse = Depends(require_role("tenant")),
) -> Dict[str, Any]:
    ids = await list_favorite_ids(current_user)
    return {"property_ids": ids}


@router.post(
    "/{property_id}",
    summary="Save an eligible published property to tenant favorites",
)
async def add_favorite_endpoint(
    property_id: str,
    current_user: UserPublicResponse = Depends(require_role("tenant")),
) -> Dict[str, Any]:
    return await add_favorite(property_id=property_id, current_user=current_user)


@router.delete(
    "/{property_id}",
    summary="Remove a property from tenant favorites",
)
async def remove_favorite_endpoint(
    property_id: str,
    current_user: UserPublicResponse = Depends(require_role("tenant")),
) -> Dict[str, Any]:
    return await remove_favorite(property_id=property_id, current_user=current_user)

