"""MongoDB document builders for conversations and direct messages."""

from datetime import datetime, timezone
from typing import Any, Dict, Optional
import uuid


def build_conversation_document(
    *,
    property_id: str,
    tenant_id: str,
    owner_id: str,
    application_id: Optional[str],
) -> Dict[str, Any]:
    """Construct a new direct conversation thread between a tenant and owner."""
    now = datetime.now(timezone.utc)
    return {
        "conversation_id": str(uuid.uuid4()),
        "participant_ids": [tenant_id, owner_id],
        "tenant_id": tenant_id,
        "owner_id": owner_id,
        "property_id": property_id,
        "application_id": application_id,
        "conversation_status": "active",
        "last_message": None,
        "last_message_at": None,
        "unread_counts": {
            tenant_id: 0,
            owner_id: 0,
        },
        "last_read_at": {
            tenant_id: None,
            owner_id: None,
        },
        "created_at": now,
        "updated_at": now,
    }


def build_message_document(
    *,
    conversation_id: str,
    sender_id: str,
    receiver_id: str,
    sender_role: str,
    content: str,
    client_message_id: Optional[str] = None,
    delivered: bool = False,
) -> Dict[str, Any]:
    """Construct a persisted text message document for MongoDB."""
    now = datetime.now(timezone.utc)
    doc: Dict[str, Any] = {
        "message_id": str(uuid.uuid4()),
        "conversation_id": conversation_id,
        "sender_id": sender_id,
        "receiver_id": receiver_id,
        "sender_role": sender_role,
        "content": content,
        "message_type": "text",
        "delivery_status": "delivered" if delivered else "sent",
        "delivered_at": now if delivered else None,
        "read_at": None,
        "created_at": now,
    }
    if client_message_id:
        doc["client_message_id"] = client_message_id
    return doc

