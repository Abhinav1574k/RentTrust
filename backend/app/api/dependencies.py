"""FastAPI dependencies for authentication and role-based access control."""

from typing import Callable, Optional

from fastapi import Depends, HTTPException, Request, status
from jwt import ExpiredSignatureError, InvalidTokenError

from app.core.config import get_settings
from app.core.security import decode_access_token
from app.schemas.user import UserPublicResponse
from app.services.auth_service import (
    get_user_by_id,
    is_token_revoked,
    is_user_session_invalidated,
)


def extract_token_from_request(request: Request) -> Optional[str]:
    """Read JWT from HttpOnly cookie first, or Bearer header as fallback."""
    settings = get_settings()
    cookie_token = request.cookies.get(settings.COOKIE_NAME)
    if cookie_token:
        return cookie_token

    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        return auth_header.removeprefix("Bearer ").strip()

    return None


async def get_current_user(request: Request) -> UserPublicResponse:
    """Validate the access token and return the authenticated user."""
    token = extract_token_from_request(request)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    try:
        payload = decode_access_token(token)
    except ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your session has expired. Please sign in again.",
        ) from exc
    except InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials.",
        ) from exc

    jti = payload.get("jti")
    user_id = payload.get("sub")
    if not jti or not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        )

    if await is_token_revoked(jti):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been signed out. Please sign in again.",
        )

    if await is_user_session_invalidated(user_id, payload.get("tv")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been invalidated. Please sign in again.",
        )

    user = await get_user_by_id(user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found.",
        )

    if user.account_status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is currently restricted or inactive.",
        )

    return user


def require_role(*allowed_roles: str) -> Callable[[UserPublicResponse], UserPublicResponse]:
    """Dependency factory enforcing role-based access control."""

    async def role_checker(
        current_user: UserPublicResponse = Depends(get_current_user),
    ) -> UserPublicResponse:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this resource.",
            )
        return current_user

    return role_checker


require_reviewer = require_role("reviewer", "admin")
require_admin = require_role("admin")

