"""Authentication and user profile service layer."""

from datetime import datetime, timezone
from typing import Any, Dict, Optional

from fastapi import HTTPException, status
from pymongo.errors import DuplicateKeyError

from app.core.security import hash_password, verify_password
from app.database import mongodb
from app.models.user import build_user_document
from app.schemas.auth import LoginRequest, RegisterRequest
from app.schemas.user import ProfileUpdateRequest, UserPublicResponse


def to_public_user(doc: Dict[str, Any]) -> UserPublicResponse:
    """Convert a MongoDB user document into a safe public schema."""
    return UserPublicResponse(
        user_id=doc["user_id"],
        full_name=doc["full_name"],
        email=doc["email"],
        role=doc["role"],
        phone_number=doc.get("phone_number"),
        profile_picture=doc.get("profile_picture"),
        account_status=doc.get("account_status", "active"),
        email_verified=bool(doc.get("email_verified", False)),
        verification_status=doc.get("verification_status", "not_submitted"),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


async def register_user(payload: RegisterRequest) -> UserPublicResponse:
    """Register a new tenant or owner account with Argon2 password hashing."""
    users = mongodb.get_collection("users")

    existing = await users.find_one({"email": payload.email}, {"_id": 1})
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    password_hash = hash_password(payload.password)
    doc = build_user_document(
        full_name=payload.full_name,
        email=payload.email,
        password_hash=password_hash,
        role=payload.role,
    )

    try:
        await users.insert_one(doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        ) from exc

    return to_public_user(doc)


async def authenticate_user(payload: LoginRequest) -> UserPublicResponse:
    """Validate email and password credentials and return the public user."""
    users = mongodb.get_collection("users")
    doc = await users.find_one({"email": payload.email})

    if doc is None or not verify_password(payload.password, doc["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if doc.get("account_status") != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is currently inactive.",
        )

    return to_public_user(doc)


async def get_user_by_id(user_id: str) -> Optional[UserPublicResponse]:
    """Retrieve a user by public user_id."""
    users = mongodb.get_collection("users")
    doc = await users.find_one({"user_id": user_id})
    if doc is None:
        return None
    return to_public_user(doc)


async def update_user_profile(
    user_id: str,
    payload: ProfileUpdateRequest,
) -> UserPublicResponse:
    """Update allowed profile fields for the authenticated user."""
    users = mongodb.get_collection("users")
    updates: Dict[str, Any] = {"updated_at": datetime.now(timezone.utc)}

    if payload.full_name is not None:
        updates["full_name"] = payload.full_name
    if "phone_number" in payload.model_fields_set:
        updates["phone_number"] = payload.phone_number

    updated_doc = await users.find_one_and_update(
        {"user_id": user_id},
        {"$set": updates},
        return_document=True,
    )

    if updated_doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found.",
        )

    return to_public_user(updated_doc)


async def revoke_token(jti: str, expires_at: datetime) -> None:
    """Store a revoked token identifier until its natural expiration."""
    revoked = mongodb.get_collection("revoked_tokens")
    await revoked.update_one(
        {"jti": jti},
        {"$setOnInsert": {"jti": jti, "expires_at": expires_at}},
        upsert=True,
    )


async def is_token_revoked(jti: str) -> bool:
    """Check whether a token identifier has been revoked."""
    revoked = mongodb.get_collection("revoked_tokens")
    doc = await revoked.find_one({"jti": jti}, {"_id": 1})
    return doc is not None


async def get_user_token_version(user_id: str) -> int:
    """Return the current session epoch/token version for a user."""
    users = mongodb.get_collection("users")
    doc = await users.find_one({"user_id": user_id}, {"token_version": 1})
    return int(doc.get("token_version", 0)) if doc else 0


async def is_user_session_invalidated(user_id: str, token_version: Optional[int]) -> bool:
    """Check whether a token's version predates the user's current token_version epoch."""
    users = mongodb.get_collection("users")
    doc = await users.find_one({"user_id": user_id}, {"token_version": 1})
    if doc is None:
        return True
    current_version = int(doc.get("token_version", 0))
    presented_version = int(token_version or 0)
    return presented_version < current_version

