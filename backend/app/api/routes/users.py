"""Authenticated user profile and role-scoped endpoints."""

from fastapi import APIRouter, Depends

from app.api.dependencies import get_current_user, require_role
from app.schemas.user import ProfileUpdateRequest, UserPublicResponse
from app.services.auth_service import update_user_profile

router = APIRouter(prefix="/users", tags=["Users"])


@router.get(
    "/me",
    response_model=UserPublicResponse,
    summary="Get authenticated user profile",
)
async def read_profile(
    current_user: UserPublicResponse = Depends(get_current_user),
) -> UserPublicResponse:
    return current_user


@router.patch(
    "/me",
    response_model=UserPublicResponse,
    summary="Update authenticated user profile",
)
async def update_profile(
    payload: ProfileUpdateRequest,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> UserPublicResponse:
    return await update_user_profile(current_user.user_id, payload)


@router.get(
    "/tenant/access-check",
    summary="Verify tenant-only role access",
)
async def tenant_access_check(
    current_user: UserPublicResponse = Depends(require_role("tenant")),
) -> dict[str, str]:
    return {"status": "authorized", "role": current_user.role}


@router.get(
    "/owner/access-check",
    summary="Verify owner-only role access",
)
async def owner_access_check(
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> dict[str, str]:
    return {"status": "authorized", "role": current_user.role}

