"""Security utilities: Argon2 password hashing and JWT token management."""

from datetime import datetime, timedelta, timezone
import secrets
from typing import Any, Dict, Tuple
import uuid

import jwt
from pwdlib import PasswordHash

from app.core.config import get_settings

password_hasher = PasswordHash.recommended()

# Ephemeral fallback only when JWT_SECRET_KEY is not configured in local dev.
_EPHEMERAL_DEV_SECRET = secrets.token_urlsafe(48)


def _get_jwt_secret() -> str:
    """Return configured JWT secret key, or ephemeral dev key if unset in development."""
    settings = get_settings()
    if settings.JWT_SECRET_KEY and settings.JWT_SECRET_KEY != "change-this-to-a-secure-random-256-bit-secret-key":
        return settings.JWT_SECRET_KEY
    if settings.APP_ENV.lower() == "production":
        raise RuntimeError("JWT_SECRET_KEY must be configured in production.")
    return _EPHEMERAL_DEV_SECRET


def hash_password(plain_password: str) -> str:
    """Hash a plain-text password using Argon2."""
    return password_hasher.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plain-text password against its stored Argon2 hash."""
    return password_hasher.verify(plain_password, password_hash)


def create_access_token(user_id: str, role: str, token_version: int = 0) -> Tuple[str, str, datetime]:
    """Create a signed JWT access token with unique jti, token version, and expiration timestamp."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES)
    jti = str(uuid.uuid4())

    payload: Dict[str, Any] = {
        "sub": user_id,
        "role": role,
        "jti": jti,
        "tv": token_version,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }

    token = jwt.encode(payload, _get_jwt_secret(), algorithm=settings.JWT_ALGORITHM)
    return token, jti, expires_at


def decode_access_token(token: str) -> Dict[str, Any]:
    """Decode and validate a JWT access token."""
    settings = get_settings()
    return jwt.decode(
        token,
        _get_jwt_secret(),
        algorithms=[settings.JWT_ALGORITHM],
        options={"require": ["sub", "exp", "jti", "role"]},
    )

