"""Pydantic schemas for Phase 9 Admin Dashboard, User Management, Verification Oversight, Property Moderation, Audit Logs, and Admin Notifications."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator


class AuditLogEntryPublic(BaseModel):
    event_id: str
    actor_id: str
    actor_role: str
    actor_name: str
    action_type: str
    target_type: str
    target_id: str
    reason_or_summary: str
    metadata: Dict[str, Any] = Field(default_factory=dict)
    timestamp: datetime


class AuditLogListResponse(BaseModel):
    items: List[AuditLogEntryPublic]
    total: int
    page: int
    page_size: int
    total_pages: int


class AdminDashboardStatsResponse(BaseModel):
    total_tenants: int
    total_owners: int
    total_active_accounts: int
    total_suspended_accounts: int
    total_properties: int
    published_properties: int
    unpublished_properties: int
    moderated_properties: int
    pending_tenant_verifications: int
    pending_owner_verifications: int
    pending_property_verifications: int
    approved_verifications: int
    rejected_verifications: int
    open_reports: int
    total_reports: int
    recent_audit_logs: List[AuditLogEntryPublic] = Field(default_factory=list)


class UserRestrictionHistoryEntry(BaseModel):
    action: Literal["restricted", "reactivated"]
    reason: str
    actor_id: str
    actor_name: str
    timestamp: datetime


class AdminUserItem(BaseModel):
    """Privacy-minimized user representation for administrative management (no passwords, tokens, raw phones, or private docs)."""

    user_id: str
    full_name: str
    masked_email: str
    role: Literal["tenant", "owner", "reviewer", "admin"]
    account_status: Literal["active", "suspended", "restricted", "inactive"]
    verification_status: str
    restriction_reason: Optional[str] = None
    restriction_history: List[UserRestrictionHistoryEntry] = Field(default_factory=list)
    property_count: int = 0
    application_count: int = 0
    created_at: datetime
    updated_at: datetime


class AdminUserListResponse(BaseModel):
    items: List[AdminUserItem]
    total: int
    page: int
    page_size: int
    total_pages: int


class UserRestrictionActionRequest(BaseModel):
    reason: str = Field(..., min_length=5, max_length=500)

    @field_validator("reason")
    @classmethod
    def clean_reason(cls, value: str) -> str:
        cleaned = " ".join(value.strip().split())
        if len(cleaned) < 5:
            raise ValueError("Reason must be at least 5 characters.")
        return cleaned


class VerificationQueueCounts(BaseModel):
    pending_tenant: int
    pending_owner: int
    pending_property: int
    approved_total: int
    rejected_total: int
    additional_info_total: int


class AdminVerificationOverviewResponse(BaseModel):
    counts: VerificationQueueCounts
    user_verifications: List[Dict[str, Any]]
    property_verifications: List[Dict[str, Any]]


class PropertyModerationHistoryEntry(BaseModel):
    action: Literal["hidden", "suspended", "restored"]
    reason: str
    actor_id: str
    actor_name: str
    timestamp: datetime


class AdminPropertyModerationItem(BaseModel):
    property_id: str
    title: str
    property_type: str
    locality: str
    city: str
    state: str
    rent_amount: int
    owner_id: str
    owner_name: str
    listing_status: str
    publication_status: str
    moderation_status: str
    moderation_reason: Optional[str] = None
    owner_verification_status: str
    property_verification_status: str
    open_report_count: int = 0
    total_report_count: int = 0
    moderation_history: List[PropertyModerationHistoryEntry] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class AdminPropertyModerationListResponse(BaseModel):
    items: List[AdminPropertyModerationItem]
    total: int
    page: int
    page_size: int
    total_pages: int


class PropertyModerationActionRequest(BaseModel):
    action: Literal["hide", "suspend", "restore"]
    reason: str = Field(..., min_length=5, max_length=500)

    @field_validator("reason")
    @classmethod
    def clean_reason(cls, value: str) -> str:
        cleaned = " ".join(value.strip().split())
        if len(cleaned) < 5:
            raise ValueError("Moderation reason must be at least 5 characters.")
        return cleaned


class AdminNotificationPublic(BaseModel):
    notification_id: str
    event_type: str
    target_type: str
    target_id: str
    title: str
    message: str
    read: bool
    created_at: datetime


class AdminNotificationListResponse(BaseModel):
    unread_count: int
    items: List[AdminNotificationPublic]

