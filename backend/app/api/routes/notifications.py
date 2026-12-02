"""In-app application and visit notification endpoints."""

from typing import Dict

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import require_role
from app.schemas.application import ApplicationNotificationPublic, NotificationListResponse
from app.schemas.user import UserPublicResponse
from app.services.notification_service import (
    list_application_notifications,
    mark_all_application_notifications_read,
    mark_application_notification_read,
)

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get(
    "",
    response_model=NotificationListResponse,
    summary="List application and visit notifications for the authenticated tenant or owner",
)
async def get_notifications_endpoint(
    unread_only: bool = Query(default=False),
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> NotificationListResponse:
    return await list_application_notifications(
        user_id=current_user.user_id,
        unread_only=unread_only,
    )


@router.post(
    "/read-all",
    summary="Mark all unread notifications as read",
)
async def mark_all_notifications_read_endpoint(
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> Dict[str, int]:
    modified = await mark_all_application_notifications_read(current_user.user_id)
    return {"marked_read": modified}


@router.post(
    "/{notification_id}/read",
    response_model=ApplicationNotificationPublic,
    summary="Mark a single notification as read",
)
async def mark_notification_read_endpoint(
    notification_id: str,
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> ApplicationNotificationPublic:
    return await mark_application_notification_read(
        notification_id=notification_id,
        user_id=current_user.user_id,
    )

