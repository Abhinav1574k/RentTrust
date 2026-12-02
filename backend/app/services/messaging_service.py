"""Direct messaging and conversation business logic, eligibility rules, pagination, and WS broadcast."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, status
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.config import get_settings
from app.database import mongodb
from app.models.messaging import build_conversation_document, build_message_document
from app.schemas.messaging import (
    ConversationCreateRequest,
    ConversationListResponse,
    ConversationParticipantSummary,
    ConversationPropertyContext,
    ConversationPublicResponse,
    LastMessagePreview,
    MessageHistoryPageResponse,
    MessagePublicResponse,
    ReadReceiptResponse,
)
from app.schemas.user import UserPublicResponse
from app.services.notification_service import (
    mark_conversation_notifications_read,
    record_message_notification_throttled,
)
from app.services.ws_manager import ws_manager


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _primary_image_url(prop_doc: Optional[Dict[str, Any]]) -> Optional[str]:
    if not prop_doc:
        return None
    images = prop_doc.get("images") or []
    if not images:
        return None
    primary = next((img for img in images if img.get("is_primary")), images[0])
    if primary.get("external_url"):
        return primary["external_url"]
    settings = get_settings()
    return f"{settings.API_PREFIX}/properties/{primary['property_id']}/images/{primary['image_id']}"


def _message_to_public(doc: Dict[str, Any]) -> MessagePublicResponse:
    return MessagePublicResponse(
        message_id=doc["message_id"],
        conversation_id=doc["conversation_id"],
        sender_id=doc["sender_id"],
        receiver_id=doc["receiver_id"],
        sender_role=doc["sender_role"],
        content=doc["content"],
        message_type=doc.get("message_type", "text"),
        delivery_status=doc.get("delivery_status", "sent"),
        created_at=_as_utc(doc["created_at"]),
        read_at=_as_utc(doc.get("read_at")),
    )


async def _hydrate_conversation_for_user(
    conv_doc: Dict[str, Any],
    viewer_user_id: str,
    viewer_role: str,
) -> ConversationPublicResponse:
    """Hydrate conversation metadata for a specific authorized participant."""
    properties = mongodb.get_collection("properties")
    users = mongodb.get_collection("users")
    verifications = mongodb.get_collection("verifications")
    applications = mongodb.get_collection("applications")

    counterpart_id = conv_doc["owner_id"] if viewer_role == "tenant" else conv_doc["tenant_id"]
    counterpart_role = "owner" if viewer_role == "tenant" else "tenant"
    counterpart_ver_type = "owner_identity" if counterpart_role == "owner" else "tenant_identity"

    prop_doc = await properties.find_one({"property_id": conv_doc["property_id"]})
    counterpart_user = await users.find_one(
        {"user_id": counterpart_id},
        {"full_name": 1, "verification_status": 1},
    )
    counterpart_ver = await verifications.find_one(
        {"user_id": counterpart_id, "verification_type": counterpart_ver_type},
        {"status": 1},
    )

    app_status: Optional[str] = None
    if conv_doc.get("application_id"):
        app_doc = await applications.find_one(
            {"application_id": conv_doc["application_id"]},
            {"status": 1},
        )
        if app_doc:
            app_status = app_doc["status"]

    counterpart_summary = ConversationParticipantSummary(
        user_id=counterpart_id,
        full_name=counterpart_user["full_name"] if counterpart_user else counterpart_role.title(),
        role=counterpart_role,
        verification_status=(
            counterpart_ver["status"]
            if counterpart_ver
            else (
                counterpart_user.get("verification_status", "not_started")
                if counterpart_user
                else "not_started"
            )
        ),
    )

    property_context = ConversationPropertyContext(
        property_id=conv_doc["property_id"],
        title=prop_doc["title"] if prop_doc else "Rental Property",
        locality=prop_doc["locality"] if prop_doc else "",
        city=prop_doc["city"] if prop_doc else "",
        rent_amount=int(prop_doc["rent_amount"]) if prop_doc else 0,
        primary_image_url=_primary_image_url(prop_doc),
        listing_status=prop_doc["listing_status"] if prop_doc else "unavailable",
    )

    lm = conv_doc.get("last_message")
    last_message_obj = (
        LastMessagePreview(
            message_id=lm["message_id"],
            sender_id=lm["sender_id"],
            sender_role=lm["sender_role"],
            preview=lm["preview"],
            created_at=_as_utc(lm["created_at"]),
        )
        if lm
        else None
    )

    unread_map = conv_doc.get("unread_counts") or {}
    unread_count = int(unread_map.get(viewer_user_id, 0))

    return ConversationPublicResponse(
        conversation_id=conv_doc["conversation_id"],
        property_id=conv_doc["property_id"],
        application_id=conv_doc.get("application_id"),
        application_status=app_status,
        conversation_status=conv_doc.get("conversation_status", "active"),
        counterpart=counterpart_summary,
        property_context=property_context,
        last_message=last_message_obj,
        last_message_at=_as_utc(conv_doc.get("last_message_at")),
        unread_count=unread_count,
        counterpart_online=ws_manager.is_user_online(counterpart_id),
        created_at=_as_utc(conv_doc["created_at"]),
        updated_at=_as_utc(conv_doc["updated_at"]),
    )


async def get_authorized_conversation_doc(
    *,
    conversation_id: str,
    current_user: UserPublicResponse,
) -> Dict[str, Any]:
    """Validate role (tenant/owner only) and conversation membership."""
    if current_user.role not in ("tenant", "owner"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Tenant and Property Owner accounts can access conversations.",
        )

    conversations = mongodb.get_collection("conversations")
    conv_doc = await conversations.find_one({"conversation_id": conversation_id})
    if conv_doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found.",
        )

    if current_user.user_id not in conv_doc.get("participant_ids", []):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this conversation.",
        )

    return conv_doc


async def create_or_get_conversation(
    *,
    current_user: UserPublicResponse,
    payload: ConversationCreateRequest,
) -> ConversationPublicResponse:
    """Create or retrieve the canonical conversation thread linked to a valid application."""
    if current_user.role not in ("tenant", "owner"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Tenant and Property Owner accounts can start conversations.",
        )

    applications = mongodb.get_collection("applications")
    properties = mongodb.get_collection("properties")

    app_doc: Optional[Dict[str, Any]] = None
    if payload.application_id:
        app_doc = await applications.find_one({"application_id": payload.application_id})
        if app_doc is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Associated rental application not found.",
            )
        if current_user.role == "tenant" and app_doc["tenant_id"] != current_user.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have access to this application.",
            )
        if current_user.role == "owner" and app_doc["owner_id"] != current_user.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not own the property for this application.",
            )
        if payload.property_id and payload.property_id != app_doc["property_id"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Provided property_id does not match the specified application.",
            )
        property_id = app_doc["property_id"]
    else:
        # Property-only initiation is tenant-only and requires a real application on that property
        if current_user.role != "tenant":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Owners must specify an application_id to start a conversation.",
            )
        property_id = payload.property_id  # validated non-empty in schema
        app_candidates = (
            await applications.find(
                {"property_id": property_id, "tenant_id": current_user.user_id}
            )
            .sort("created_at", -1)
            .limit(5)
            .to_list(length=5)
        )
        if not app_candidates:
            prop_exists = await properties.find_one({"property_id": property_id}, {"property_id": 1})
            if prop_exists is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Property listing not found.",
                )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Submit a rental application for this property before messaging the owner.",
            )
        app_doc = next((a for a in app_candidates if a.get("is_active")), app_candidates[0])

    prop_doc = await properties.find_one({"property_id": property_id})
    if prop_doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Associated property listing not found.",
        )

    tenant_id = app_doc["tenant_id"]
    owner_id = prop_doc["owner_id"]

    conversations = mongodb.get_collection("conversations")
    existing = await conversations.find_one(
        {"property_id": property_id, "tenant_id": tenant_id, "owner_id": owner_id}
    )
    if existing is not None:
        # Keep conversation linked to latest/requested application if different
        if app_doc["application_id"] != existing.get("application_id") and (
            app_doc.get("is_active") or payload.application_id
        ):
            existing = await conversations.find_one_and_update(
                {"conversation_id": existing["conversation_id"]},
                {"$set": {"application_id": app_doc["application_id"], "updated_at": datetime.now(timezone.utc)}},
                return_document=ReturnDocument.AFTER,
            ) or existing
        return await _hydrate_conversation_for_user(existing, current_user.user_id, current_user.role)

    conv_doc = build_conversation_document(
        property_id=property_id,
        tenant_id=tenant_id,
        owner_id=owner_id,
        application_id=app_doc["application_id"],
    )
    try:
        await conversations.insert_one(conv_doc)
    except DuplicateKeyError:
        conv_doc = await conversations.find_one(
            {"property_id": property_id, "tenant_id": tenant_id, "owner_id": owner_id}
        )

    return await _hydrate_conversation_for_user(conv_doc, current_user.user_id, current_user.role)


async def list_user_conversations(current_user: UserPublicResponse) -> ConversationListResponse:
    """List all conversations belonging to the authenticated tenant or owner."""
    if current_user.role not in ("tenant", "owner"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Tenant and Property Owner accounts can view inbox conversations.",
        )

    conversations = mongodb.get_collection("conversations")
    docs = (
        await conversations.find({"participant_ids": current_user.user_id})
        .sort("updated_at", -1)
        .to_list(length=100)
    )
    items: List[ConversationPublicResponse] = []
    total_unread = 0
    for doc in docs:
        hydrated = await _hydrate_conversation_for_user(doc, current_user.user_id, current_user.role)
        total_unread += hydrated.unread_count
        items.append(hydrated)

    return ConversationListResponse(total_unread=total_unread, items=items)


async def get_conversation_detail(
    *,
    conversation_id: str,
    current_user: UserPublicResponse,
) -> ConversationPublicResponse:
    conv_doc = await get_authorized_conversation_doc(
        conversation_id=conversation_id,
        current_user=current_user,
    )
    return await _hydrate_conversation_for_user(conv_doc, current_user.user_id, current_user.role)


async def get_conversation_messages(
    *,
    conversation_id: str,
    current_user: UserPublicResponse,
    before: Optional[str] = None,
    limit: int = 30,
) -> MessageHistoryPageResponse:
    """Return cursor-paginated message history in ascending chronological order."""
    await get_authorized_conversation_doc(
        conversation_id=conversation_id,
        current_user=current_user,
    )

    messages = mongodb.get_collection("messages")
    query: Dict[str, Any] = {"conversation_id": conversation_id}

    if before:
        pivot = await messages.find_one(
            {"conversation_id": conversation_id, "message_id": before},
            {"created_at": 1, "_id": 1},
        )
        if pivot is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Pagination cursor message not found in this conversation.",
            )
        query["$or"] = [
            {"created_at": {"$lt": pivot["created_at"]}},
            {"created_at": pivot["created_at"], "_id": {"$lt": pivot["_id"]}},
        ]

    rows = (
        await messages.find(query)
        .sort([("created_at", -1), ("_id", -1)])
        .limit(limit + 1)
        .to_list(length=limit + 1)
    )
    has_more = len(rows) > limit
    page_rows = rows[:limit]
    page_rows.reverse()  # chronological ascending [oldest -> newest]

    items = [_message_to_public(row) for row in page_rows]
    next_cursor = items[0].message_id if (has_more and items) else None

    return MessageHistoryPageResponse(
        conversation_id=conversation_id,
        items=items,
        limit=limit,
        has_more=has_more,
        next_cursor=next_cursor,
    )


async def send_message(
    *,
    conversation_id: str,
    current_user: UserPublicResponse,
    content: str,
    client_message_id: Optional[str] = None,
) -> MessagePublicResponse:
    """Persist a validated message, update conversation state, notify & broadcast in real time."""
    conv_doc = await get_authorized_conversation_doc(
        conversation_id=conversation_id,
        current_user=current_user,
    )

    if not ws_manager.check_message_rate_limit(current_user.user_id):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="You are sending messages too quickly. Please wait a moment.",
        )

    sender_id = current_user.user_id
    sender_role = current_user.role
    receiver_id = conv_doc["owner_id"] if sender_id == conv_doc["tenant_id"] else conv_doc["tenant_id"]
    receiver_role = "owner" if sender_role == "tenant" else "tenant"

    messages = mongodb.get_collection("messages")
    if client_message_id:
        existing_msg = await messages.find_one(
            {
                "conversation_id": conversation_id,
                "sender_id": sender_id,
                "client_message_id": client_message_id,
            }
        )
        if existing_msg is not None:
            return _message_to_public(existing_msg)

    recipient_online = ws_manager.is_user_online(receiver_id)
    msg_doc = build_message_document(
        conversation_id=conversation_id,
        sender_id=sender_id,
        receiver_id=receiver_id,
        sender_role=sender_role,
        content=content,
        client_message_id=client_message_id,
        delivered=recipient_online,
    )

    try:
        await messages.insert_one(msg_doc)
    except DuplicateKeyError:
        if client_message_id:
            dup = await messages.find_one(
                {
                    "conversation_id": conversation_id,
                    "sender_id": sender_id,
                    "client_message_id": client_message_id,
                }
            )
            if dup is not None:
                return _message_to_public(dup)
        raise

    now = _as_utc(msg_doc["created_at"])
    preview_text = content if len(content) <= 100 else content[:97] + "..."
    last_message_payload = {
        "message_id": msg_doc["message_id"],
        "sender_id": sender_id,
        "sender_role": sender_role,
        "preview": preview_text,
        "created_at": now,
    }

    conversations = mongodb.get_collection("conversations")
    updated_conv = await conversations.find_one_and_update(
        {"conversation_id": conversation_id},
        {
            "$set": {
                "last_message": last_message_payload,
                "last_message_at": now,
                "updated_at": now,
            },
            "$inc": {f"unread_counts.{receiver_id}": 1},
        },
        return_document=ReturnDocument.AFTER,
    )

    public_msg = _message_to_public(msg_doc)

    # Real-time WebSocket broadcasts
    await ws_manager.broadcast_to_conversation(
        conversation_id,
        {
            "type": "message:new",
            "conversation_id": conversation_id,
            "message": public_msg.model_dump(mode="json"),
        },
    )

    if updated_conv is not None:
        sender_conv = await _hydrate_conversation_for_user(updated_conv, sender_id, sender_role)
        receiver_conv = await _hydrate_conversation_for_user(updated_conv, receiver_id, receiver_role)
        await ws_manager.send_to_user(
            sender_id,
            {
                "type": "conversation:updated",
                "conversation": sender_conv.model_dump(mode="json"),
            },
        )
        await ws_manager.send_to_user(
            receiver_id,
            {
                "type": "conversation:updated",
                "conversation": receiver_conv.model_dump(mode="json"),
            },
        )

    # Throttled notification if recipient does not currently have this conversation open
    if not ws_manager.is_user_viewing_conversation(receiver_id, conversation_id):
        prop_doc = await mongodb.get_collection("properties").find_one(
            {"property_id": conv_doc["property_id"]},
            {"title": 1},
        )
        prop_title = prop_doc["title"] if prop_doc else "your rental inquiry"
        await record_message_notification_throttled(
            user_id=receiver_id,
            conversation_id=conversation_id,
            application_id=conv_doc.get("application_id"),
            property_id=conv_doc["property_id"],
            sender_name=current_user.full_name,
            property_title=prop_title,
        )

    return public_msg


async def mark_conversation_read(
    *,
    conversation_id: str,
    current_user: UserPublicResponse,
) -> ReadReceiptResponse:
    """Mark all incoming messages in this conversation read by the authenticated participant."""
    conv_doc = await get_authorized_conversation_doc(
        conversation_id=conversation_id,
        current_user=current_user,
    )

    now = datetime.now(timezone.utc)
    messages = mongodb.get_collection("messages")
    res = await messages.update_many(
        {
            "conversation_id": conversation_id,
            "receiver_id": current_user.user_id,
            "read_at": None,
        },
        {
            "$set": {
                "read_at": now,
                "delivery_status": "read",
            }
        },
    )

    conversations = mongodb.get_collection("conversations")
    updated_conv = await conversations.find_one_and_update(
        {"conversation_id": conversation_id},
        {
            "$set": {
                f"unread_counts.{current_user.user_id}": 0,
                f"last_read_at.{current_user.user_id}": now,
            }
        },
        return_document=ReturnDocument.AFTER,
    )

    await mark_conversation_notifications_read(current_user.user_id, conversation_id)

    reader_role = current_user.role
    other_id = conv_doc["owner_id"] if current_user.user_id == conv_doc["tenant_id"] else conv_doc["tenant_id"]
    other_role = "owner" if reader_role == "tenant" else "tenant"

    if int(res.modified_count) > 0:
        await ws_manager.broadcast_to_conversation(
            conversation_id,
            {
                "type": "message:read",
                "conversation_id": conversation_id,
                "reader_id": current_user.user_id,
                "reader_role": reader_role,
                "read_at": now.isoformat(),
            },
        )

    if updated_conv is not None:
        reader_conv = await _hydrate_conversation_for_user(updated_conv, current_user.user_id, reader_role)
        other_conv = await _hydrate_conversation_for_user(updated_conv, other_id, other_role)
        await ws_manager.send_to_user(
            current_user.user_id,
            {"type": "conversation:updated", "conversation": reader_conv.model_dump(mode="json")},
        )
        await ws_manager.send_to_user(
            other_id,
            {"type": "conversation:updated", "conversation": other_conv.model_dump(mode="json")},
        )

    return ReadReceiptResponse(
        conversation_id=conversation_id,
        marked_read_count=int(res.modified_count),
        unread_count=0,
        read_at=now,
    )
