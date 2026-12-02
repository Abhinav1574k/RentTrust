"""Strictly Admin-only endpoints for Dashboard, Users, Verification Oversight, Moderation, Reports, Audit Logs & Admin Notifications."""

from datetime import datetime
from typing import Dict, Optional

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import require_admin
from app.schemas.admin import (
    AdminDashboardStatsResponse,
    AdminNotificationListResponse,
    AdminNotificationPublic,
    AdminPropertyModerationItem,
    AdminPropertyModerationListResponse,
    AdminUserItem,
    AdminUserListResponse,
    AdminVerificationOverviewResponse,
    AuditLogListResponse,
    PropertyModerationActionRequest,
    UserRestrictionActionRequest,
)
from app.schemas.report import (
    AdminReportListResponse,
    AdminReportPublicResponse,
    AdminReportUpdateRequest,
)
from app.schemas.user import UserPublicResponse
from app.services.admin_service import (
    get_admin_dashboard_stats,
    get_managed_user_detail,
    get_verification_oversight_summary,
    list_managed_users,
    reactivate_user_account,
    restrict_user_account,
)
from app.services.audit_service import list_audit_logs
from app.services.moderation_service import (
    list_properties_for_moderation,
    moderate_property_listing,
)
from app.services.notification_service import (
    list_admin_notifications,
    mark_admin_notification_read,
    mark_all_admin_notifications_read,
)
from app.services.report_service import (
    get_admin_report_detail,
    list_admin_reports,
    update_admin_report,
)

router = APIRouter(prefix="/admin", tags=["Admin & Trust Management"])


@router.get(
    "/dashboard",
    response_model=AdminDashboardStatsResponse,
    summary="Real-time administrative dashboard statistics and recent audit activity",
)
async def admin_dashboard_endpoint(
    _: UserPublicResponse = Depends(require_admin),
) -> AdminDashboardStatsResponse:
    return await get_admin_dashboard_stats()


# ---------------------------------------------------------------------------
# User Management
# ---------------------------------------------------------------------------


@router.get(
    "/users",
    response_model=AdminUserListResponse,
    summary="List, search, and filter registered tenants and owners",
)
async def admin_list_users_endpoint(
    q: Optional[str] = Query(default=None, max_length=80),
    role: Optional[str] = Query(default=None),
    account_status: Optional[str] = Query(default=None),
    registered_after: Optional[datetime] = Query(default=None),
    page: int = Query(default=1, ge=1, le=500),
    page_size: int = Query(default=20, ge=1, le=50),
    _: UserPublicResponse = Depends(require_admin),
) -> AdminUserListResponse:
    return await list_managed_users(
        q=q,
        role=role,
        account_status=account_status,
        registered_after=registered_after,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/users/{user_id}",
    response_model=AdminUserItem,
    summary="Get privacy-safe user summary and restriction history",
)
async def admin_user_detail_endpoint(
    user_id: str,
    _: UserPublicResponse = Depends(require_admin),
) -> AdminUserItem:
    return await get_managed_user_detail(user_id)


@router.post(
    "/users/{user_id}/restrict",
    response_model=AdminUserItem,
    summary="Restrict/suspend a tenant or owner account and invalidate active sessions",
)
async def admin_restrict_user_endpoint(
    user_id: str,
    payload: UserRestrictionActionRequest,
    admin: UserPublicResponse = Depends(require_admin),
) -> AdminUserItem:
    return await restrict_user_account(
        target_user_id=user_id,
        admin=admin,
        payload=payload,
    )


@router.post(
    "/users/{user_id}/reactivate",
    response_model=AdminUserItem,
    summary="Reactivate a previously suspended tenant or owner account",
)
async def admin_reactivate_user_endpoint(
    user_id: str,
    payload: UserRestrictionActionRequest,
    admin: UserPublicResponse = Depends(require_admin),
) -> AdminUserItem:
    return await reactivate_user_account(
        target_user_id=user_id,
        admin=admin,
        payload=payload,
    )


# ---------------------------------------------------------------------------
# Verification Oversight (Reuses Phase 3 Data & Workflows)
# ---------------------------------------------------------------------------


@router.get(
    "/verifications/overview",
    response_model=AdminVerificationOverviewResponse,
    summary="Unified administrative verification oversight across tenant, owner, and property queues",
)
async def admin_verification_overview_endpoint(
    verification_type: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    q: Optional[str] = Query(default=None, max_length=80),
    _: UserPublicResponse = Depends(require_admin),
) -> AdminVerificationOverviewResponse:
    return await get_verification_oversight_summary(
        verification_type=verification_type,
        status_filter=status_filter,
        q=q,
    )


# ---------------------------------------------------------------------------
# Property Moderation
# ---------------------------------------------------------------------------


@router.get(
    "/properties",
    response_model=AdminPropertyModerationListResponse,
    summary="Browse and filter property listings for moderation",
)
async def admin_list_properties_endpoint(
    q: Optional[str] = Query(default=None, max_length=80),
    listing_status: Optional[str] = Query(default=None),
    moderation_status: Optional[str] = Query(default=None),
    reported_only: bool = Query(default=False),
    page: int = Query(default=1, ge=1, le=500),
    page_size: int = Query(default=20, ge=1, le=50),
    _: UserPublicResponse = Depends(require_admin),
) -> AdminPropertyModerationListResponse:
    return await list_properties_for_moderation(
        q=q,
        listing_status=listing_status,
        moderation_status=moderation_status,
        reported_only=reported_only,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/properties/{property_id}/moderate",
    response_model=AdminPropertyModerationItem,
    summary="Hide, suspend, or restore a property listing with recorded reason & audit log",
)
async def admin_moderate_property_endpoint(
    property_id: str,
    payload: PropertyModerationActionRequest,
    admin: UserPublicResponse = Depends(require_admin),
) -> AdminPropertyModerationItem:
    return await moderate_property_listing(
        property_id=property_id,
        admin=admin,
        payload=payload,
    )


# ---------------------------------------------------------------------------
# Reports & Complaints Queue
# ---------------------------------------------------------------------------


@router.get(
    "/reports",
    response_model=AdminReportListResponse,
    summary="List and filter user reports and complaints",
)
async def admin_list_reports_endpoint(
    category: Optional[str] = Query(default=None),
    priority: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1, le=500),
    page_size: int = Query(default=20, ge=1, le=50),
    _: UserPublicResponse = Depends(require_admin),
) -> AdminReportListResponse:
    return await list_admin_reports(
        category=category,
        priority=priority,
        status_filter=status_filter,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/reports/{report_id}",
    response_model=AdminReportPublicResponse,
    summary="Inspect a report with full history and internal admin notes",
)
async def admin_report_detail_endpoint(
    report_id: str,
    _: UserPublicResponse = Depends(require_admin),
) -> AdminReportPublicResponse:
    return await get_admin_report_detail(report_id)


@router.patch(
    "/reports/{report_id}",
    response_model=AdminReportPublicResponse,
    summary="Assign, annotate, update status, resolve, or dismiss a report",
)
async def admin_update_report_endpoint(
    report_id: str,
    payload: AdminReportUpdateRequest,
    admin: UserPublicResponse = Depends(require_admin),
) -> AdminReportPublicResponse:
    return await update_admin_report(
        report_id=report_id,
        admin=admin,
        payload=payload,
    )


# ---------------------------------------------------------------------------
# Audit Logs & Admin Notifications
# ---------------------------------------------------------------------------


@router.get(
    "/audit-logs",
    response_model=AuditLogListResponse,
    summary="Searchable, paginated administrative audit trail",
)
async def admin_audit_logs_endpoint(
    action_type: Optional[str] = Query(default=None, max_length=60),
    target_type: Optional[str] = Query(default=None, max_length=60),
    q: Optional[str] = Query(default=None, max_length=80),
    page: int = Query(default=1, ge=1, le=500),
    page_size: int = Query(default=20, ge=1, le=50),
    _: UserPublicResponse = Depends(require_admin),
) -> AuditLogListResponse:
    return await list_audit_logs(
        action_type=action_type,
        target_type=target_type,
        q=q,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/notifications",
    response_model=AdminNotificationListResponse,
    summary="List administrative alerts (reports, pending verifications, moderation)",
)
async def admin_notifications_endpoint(
    admin: UserPublicResponse = Depends(require_admin),
) -> AdminNotificationListResponse:
    return await list_admin_notifications(admin_user_id=admin.user_id)


@router.post(
    "/notifications/read-all",
    summary="Mark all administrative notifications read for the current admin",
)
async def admin_notifications_read_all_endpoint(
    admin: UserPublicResponse = Depends(require_admin),
) -> Dict[str, int]:
    count = await mark_all_admin_notifications_read(admin.user_id)
    return {"marked_read": count}


@router.post(
    "/notifications/{notification_id}/read",
    response_model=AdminNotificationPublic,
    summary="Mark one administrative notification read",
)
async def admin_notification_read_endpoint(
    notification_id: str,
    admin: UserPublicResponse = Depends(require_admin),
) -> AdminNotificationPublic:
    return await mark_admin_notification_read(
        notification_id=notification_id,
        admin_user_id=admin.user_id,
    )

