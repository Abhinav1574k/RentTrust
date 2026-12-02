"""In-app notification persistence for verification and application/visit workflows (email provider not configured)."""

from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import HTTPException, status
from pymongo import ReturnDocument

from app.database import mongodb
from app.models.application import build_application_notification_document
from app.models.report import build_admin_notification_document
from app.models.verification import build_verification_notification
from app.schemas.admin import AdminNotificationListResponse, AdminNotificationPublic
from app.schemas.application import ApplicationNotificationPublic, NotificationListResponse
from app.schemas.verification import VerificationNotificationResponse


async def record_verification_notification(
    *,
    user_id: str,
    verification_id: str,
    event_type: str,
    title: str,
    message: str,
) -> None:
    """Persist an in-app notification for a verification lifecycle transition."""
    notifications = mongodb.get_collection("verification_notifications")
    doc = build_verification_notification(
        user_id=user_id,
        verification_id=verification_id,
        event_type=event_type,
        title=title,
        message=message,
    )
    await notifications.insert_one(doc)


async def list_user_notifications(user_id: str, limit: int = 20) -> List[VerificationNotificationResponse]:
    """Return recent verification notifications for the authenticated user."""
    notifications = mongodb.get_collection("verification_notifications")
    cursor = notifications.find({"user_id": user_id}).sort("created_at", -1).limit(limit)
    docs = await cursor.to_list(length=limit)
    return [
        VerificationNotificationResponse(
            notification_id=doc["notification_id"],
            verification_id=doc["verification_id"],
            event_type=doc["event_type"],
            title=doc["title"],
            message=doc["message"],
            read=bool(doc.get("read", False)),
            email_delivery_status=doc.get("email_delivery_status", "not_configured"),
            created_at=doc["created_at"],
        )
        for doc in docs
    ]


# ---------------------------------------------------------------------------
# Phase 6: Application & Visit Scheduling Notifications
# ---------------------------------------------------------------------------


async def record_application_notification(
    *,
    user_id: str,
    application_id: Optional[str],
    property_id: str,
    event_type: str,
    title: str,
    message: str,
    conversation_id: Optional[str] = None,
) -> None:
    """Persist an in-app notification for an application, visit, or message event."""
    notifications = mongodb.get_collection("application_notifications")
    doc = build_application_notification_document(
        user_id=user_id,
        application_id=application_id,
        property_id=property_id,
        conversation_id=conversation_id,
        event_type=event_type,
        title=title,
        message=message,
    )
    await notifications.insert_one(doc)


async def record_message_notification_throttled(
    *,
    user_id: str,
    conversation_id: str,
    application_id: Optional[str],
    property_id: str,
    sender_name: str,
    property_title: str,
) -> None:
    """Persist a message notification unless an unread alert was already sent recently."""
    notifications = mongodb.get_collection("application_notifications")
    recent_cutoff = datetime.now(timezone.utc) - timedelta(minutes=5)
    existing_unread = await notifications.find_one(
        {
            "user_id": user_id,
            "conversation_id": conversation_id,
            "event_type": "message_new",
            "read": False,
            "created_at": {"$gte": recent_cutoff},
        },
        {"notification_id": 1},
    )
    if existing_unread is not None:
        return

    await record_application_notification(
        user_id=user_id,
        application_id=application_id,
        property_id=property_id,
        conversation_id=conversation_id,
        event_type="message_new",
        title="New Direct Message",
        message=f"{sender_name} sent you a message about '{property_title}'.",
    )


async def mark_conversation_notifications_read(user_id: str, conversation_id: str) -> None:
    """Mark unread message notifications for this conversation as read."""
    notifications = mongodb.get_collection("application_notifications")
    now = datetime.now(timezone.utc)
    await notifications.update_many(
        {
            "user_id": user_id,
            "conversation_id": conversation_id,
            "event_type": "message_new",
            "read": False,
        },
        {"$set": {"read": True, "read_at": now}},
    )


async def list_application_notifications(
    *,
    user_id: str,
    unread_only: bool = False,
    limit: int = 40,
) -> NotificationListResponse:
    """List recent application/visit/message notifications and unread count for the authenticated user."""
    notifications = mongodb.get_collection("application_notifications")
    query = {"user_id": user_id}
    if unread_only:
        query["read"] = False

    unread_count = await notifications.count_documents({"user_id": user_id, "read": False})
    docs = await notifications.find(query).sort("created_at", -1).limit(limit).to_list(length=limit)

    items = [
        ApplicationNotificationPublic(
            notification_id=doc["notification_id"],
            application_id=doc.get("application_id"),
            property_id=doc["property_id"],
            conversation_id=doc.get("conversation_id"),
            event_type=doc["event_type"],
            title=doc["title"],
            message=doc["message"],
            read=bool(doc.get("read", False)),
            read_at=doc.get("read_at"),
            email_delivery_status=doc.get("email_delivery_status", "not_configured"),
            created_at=doc["created_at"],
        )
        for doc in docs
    ]
    return NotificationListResponse(unread_count=unread_count, items=items)


async def mark_application_notification_read(
    *,
    notification_id: str,
    user_id: str,
) -> ApplicationNotificationPublic:
    """Mark one notification as read if it belongs to the authenticated user."""
    notifications = mongodb.get_collection("application_notifications")
    now = datetime.now(timezone.utc)
    doc = await notifications.find_one_and_update(
        {"notification_id": notification_id, "user_id": user_id},
        {"$set": {"read": True, "read_at": now}},
        return_document=ReturnDocument.AFTER,
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found.",
        )
    return ApplicationNotificationPublic(
        notification_id=doc["notification_id"],
        application_id=doc.get("application_id"),
        property_id=doc["property_id"],
        conversation_id=doc.get("conversation_id"),
        event_type=doc["event_type"],
        title=doc["title"],
        message=doc["message"],
        read=bool(doc.get("read", False)),
        read_at=doc.get("read_at"),
        email_delivery_status=doc.get("email_delivery_status", "not_configured"),
        created_at=doc["created_at"],
    )


async def mark_all_application_notifications_read(user_id: str) -> int:
    """Mark all unread application notifications read for the authenticated user."""
    notifications = mongodb.get_collection("application_notifications")
    now = datetime.now(timezone.utc)
    res = await notifications.update_many(
        {"user_id": user_id, "read": False},
        {"$set": {"read": True, "read_at": now}},
    )
    return int(res.modified_count)


# ---------------------------------------------------------------------------
# Phase 9: Administrative Notifications
# ---------------------------------------------------------------------------


async def record_admin_notification(
    *,
    event_type: str,
    target_type: str,
    target_id: str,
    title: str,
    message: str,
    dedup_window_minutes: int = 5,
) -> None:
    """Persist a deduplicated administrative notification for important trust/moderation events."""
    admin_notifications = mongodb.get_collection("admin_notifications")
    if dedup_window_minutes > 0:
        cutoff = datetime.now(timezone.utc) - timedelta(minutes=dedup_window_minutes)
        existing = await admin_notifications.find_one(
            {
                "event_type": event_type,
                "target_id": target_id,
                "created_at": {"$gte": cutoff},
            },
            {"notification_id": 1},
        )
        if existing is not None:
            return

    doc = build_admin_notification_document(
        event_type=event_type,
        target_type=target_type,
        target_id=target_id,
        title=title,
        message=message,
    )
    await admin_notifications.insert_one(doc)


async def list_admin_notifications(
    *,
    admin_user_id: str,
    limit: int = 30,
) -> AdminNotificationListResponse:
    """List recent administrative notifications with per-admin read tracking."""
    admin_notifications = mongodb.get_collection("admin_notifications")
    unread_count = await admin_notifications.count_documents(
        {"read_by": {"$ne": admin_user_id}}
    )
    docs = (
        await admin_notifications.find({})
        .sort("created_at", -1)
        .limit(limit)
        .to_list(length=limit)
    )
    items = [
        AdminNotificationPublic(
            notification_id=doc["notification_id"],
            event_type=doc["event_type"],
            target_type=doc["target_type"],
            target_id=doc["target_id"],
            title=doc["title"],
            message=doc["message"],
            read=admin_user_id in (doc.get("read_by") or []),
            created_at=doc["created_at"],
        )
        for doc in docs
    ]
    return AdminNotificationListResponse(unread_count=unread_count, items=items)


async def mark_admin_notification_read(
    *,
    notification_id: str,
    admin_user_id: str,
) -> AdminNotificationPublic:
    admin_notifications = mongodb.get_collection("admin_notifications")
    doc = await admin_notifications.find_one_and_update(
        {"notification_id": notification_id},
        {"$addToSet": {"read_by": admin_user_id}},
        return_document=ReturnDocument.AFTER,
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Admin notification not found.",
        )
    return AdminNotificationPublic(
        notification_id=doc["notification_id"],
        event_type=doc["event_type"],
        target_type=doc["target_type"],
        target_id=doc["target_id"],
        title=doc["title"],
        message=doc["message"],
        read=True,
        created_at=doc["created_at"],
    )


async def mark_all_admin_notifications_read(admin_user_id: str) -> int:
    admin_notifications = mongodb.get_collection("admin_notifications")
    res = await admin_notifications.update_many(
        {"read_by": {"$ne": admin_user_id}},
        {"$addToSet": {"read_by": admin_user_id}},
    )
    return int(res.modified_count)
