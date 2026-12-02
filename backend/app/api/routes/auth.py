"""Authentication endpoints: register, login, logout, current user, and email verification readiness."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request, Response, status
from jwt import InvalidTokenError

from app.api.dependencies import extract_token_from_request, get_current_user
from app.core.config import get_settings
from app.core.security import create_access_token, decode_access_token
from app.schemas.auth import (
    AuthResponse,
    EmailVerificationStatusResponse,
    LoginRequest,
    MessageResponse,
    RegisterRequest,
)
from app.schemas.user import UserPublicResponse
from app.services.auth_service import (
    authenticate_user,
    get_user_token_version,
    register_user,
    revoke_token,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _set_auth_cookie(response: Response, token: str) -> None:
    """Attach the signed JWT in an HttpOnly cookie."""
    settings = get_settings()
    response.set_cookie(
        key=settings.COOKIE_NAME,
        value=token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        domain=settings.COOKIE_DOMAIN or None,
        max_age=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )


def _clear_auth_cookie(response: Response) -> None:
    """Remove the HttpOnly authentication cookie."""
    settings = get_settings()
    response.delete_cookie(
        key=settings.COOKIE_NAME,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        domain=settings.COOKIE_DOMAIN or None,
        path="/",
    )


@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new Tenant or Property Owner account",
)
async def register(payload: RegisterRequest, response: Response) -> AuthResponse:
    user = await register_user(payload)
    token, _, _ = create_access_token(user_id=user.user_id, role=user.role)
    _set_auth_cookie(response, token)
    return AuthResponse(message="Account created successfully.", user=user)


@router.post(
    "/login",
    response_model=AuthResponse,
    status_code=status.HTTP_200_OK,
    summary="Sign in with email and password",
)
async def login(payload: LoginRequest, response: Response) -> AuthResponse:
    user = await authenticate_user(payload)
    token_version = await get_user_token_version(user.user_id)
    token, _, _ = create_access_token(
        user_id=user.user_id,
        role=user.role,
        token_version=token_version,
    )
    _set_auth_cookie(response, token)
    return AuthResponse(message="Signed in successfully.", user=user)


@router.post(
    "/logout",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
    summary="Sign out and revoke the current access token",
)
async def logout(request: Request, response: Response) -> MessageResponse:
    token = extract_token_from_request(request)
    if token:
        try:
            payload = decode_access_token(token)
            jti = payload.get("jti")
            exp = payload.get("exp")
            if jti and exp:
                expires_at = datetime.fromtimestamp(int(exp), tz=timezone.utc)
                await revoke_token(jti=jti, expires_at=expires_at)
        except InvalidTokenError:
            pass

    _clear_auth_cookie(response)
    return MessageResponse(message="Signed out successfully.")


@router.get(
    "/me",
    response_model=UserPublicResponse,
    summary="Retrieve the currently authenticated user",
)
async def get_me(
    current_user: UserPublicResponse = Depends(get_current_user),
) -> UserPublicResponse:
    return current_user


@router.get(
    "/email-verification-status",
    response_model=EmailVerificationStatusResponse,
    summary="Check email verification status and provider readiness (Phase 3 prep)",
)
async def email_verification_status(
    current_user: UserPublicResponse = Depends(get_current_user),
) -> EmailVerificationStatusResponse:
    return EmailVerificationStatusResponse(
        email_verified=current_user.email_verified,
        verification_configured=False,
        message=(
            "Email delivery provider is not configured in Phase 2. "
            "Time-limited email verification tokens will be enabled in Phase 3."
        ),
    )

