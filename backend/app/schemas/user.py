"""User public and profile update Pydantic schemas."""

from datetime import datetime
import re
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

PHONE_PATTERN = re.compile(r"^\+?[0-9\s\-()]{7,20}$")


class UserPublicResponse(BaseModel):
    """Public user representation (never exposes password_hash or internal _id)."""

    user_id: str
    full_name: str
    email: EmailStr
    role: Literal["tenant", "owner", "reviewer", "admin"]
    phone_number: Optional[str] = None
    profile_picture: Optional[str] = None
    account_status: str
    email_verified: bool
    verification_status: str
    created_at: datetime
    updated_at: datetime


class ProfileUpdateRequest(BaseModel):
    """Allowed editable profile fields for authenticated users."""

    full_name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    phone_number: Optional[str] = Field(default=None, max_length=20)

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = " ".join(value.strip().split())
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned

    @field_validator("phone_number")
    @classmethod
    def validate_phone_number(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if cleaned == "":
            return None
        if not PHONE_PATTERN.match(cleaned):
            raise ValueError("Please enter a valid phone number (7-20 digits).")
        return cleaned

