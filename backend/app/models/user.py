"""MongoDB user document helpers."""

from datetime import datetime, timezone
from typing import Any, Dict, Literal
import uuid

UserRole = Literal["tenant", "owner"]


def build_user_document(
    *,
    full_name: str,
    email: str,
    password_hash: str,
    role: UserRole,
) -> Dict[str, Any]:
    """Build a new user document ready for insertion into MongoDB."""
    now = datetime.now(timezone.utc)
    return {
        "user_id": str(uuid.uuid4()),
        "full_name": full_name.strip(),
        "email": email.strip().lower(),
        "password_hash": password_hash,
        "role": role,
        "phone_number": None,
        "profile_picture": None,
        "account_status": "active",
        "email_verified": False,
        "verification_status": "not_submitted",
        "created_at": now,
        "updated_at": now,
    }

