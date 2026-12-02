"""Pydantic schemas for user reports, complaints, and administrative resolution workflows."""

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

ReportTargetType = Literal["property", "user", "conversation", "platform"]

ReportCategory = Literal[
    "suspicious_listing",
    "misleading_information",
    "suspected_fraud",
    "inappropriate_behavior",
    "messaging_abuse",
    "other",
]

ReportStatus = Literal[
    "open",
    "under_review",
    "awaiting_information",
    "resolved",
    "dismissed",
]

ReportPriority = Literal["low", "medium", "high", "urgent"]

ACTIVE_REPORT_STATUSES = {"open", "under_review", "awaiting_information"}
TERMINAL_REPORT_STATUSES = {"resolved", "dismissed"}


class ReportCreateRequest(BaseModel):
    target_type: ReportTargetType
    target_id: Optional[str] = Field(default=None, max_length=100)
    category: ReportCategory
    description: str = Field(..., min_length=15, max_length=2000)

    @field_validator("target_id")
    @classmethod
    def clean_target_id(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("description")
    @classmethod
    def validate_description(cls, value: str) -> str:
        cleaned = " ".join(value.strip().split())
        if len(cleaned) < 15:
            raise ValueError("Report description must be at least 15 characters.")
        return cleaned

    @model_validator(mode="after")
    def validate_target_id_presence(self) -> "ReportCreateRequest":
        if self.target_type != "platform" and not self.target_id:
            raise ValueError("target_id is required when reporting a property, user, or conversation.")
        return self


class ReportHistoryEntryPublic(BaseModel):
    event_id: str
    action: str
    from_status: Optional[str] = None
    to_status: str
    actor_role: str
    summary: str
    timestamp: datetime


class ReportInternalNotePublic(BaseModel):
    note_id: str
    admin_id: str
    admin_name: str
    note: str
    created_at: datetime


class UserReportPublicResponse(BaseModel):
    """Reporter-safe view (never exposes internal administrative notes or assignee details)."""

    report_id: str
    target_type: ReportTargetType
    target_id: Optional[str] = None
    category: ReportCategory
    description: str
    status: ReportStatus
    resolution_summary: Optional[str] = None
    history: List[ReportHistoryEntryPublic] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class UserReportListResponse(BaseModel):
    items: List[UserReportPublicResponse]
    total: int


class AdminReportPublicResponse(BaseModel):
    """Full administrative report detail including priority, assignment, and internal notes."""

    report_id: str
    reporter_id: str
    reporter_name: str
    reporter_role: str
    target_type: ReportTargetType
    target_id: Optional[str] = None
    target_summary: Optional[str] = None
    category: ReportCategory
    description: str
    status: ReportStatus
    priority: ReportPriority
    assigned_admin_id: Optional[str] = None
    assigned_admin_name: Optional[str] = None
    internal_notes: List[ReportInternalNotePublic] = Field(default_factory=list)
    resolution_summary: Optional[str] = None
    history: List[ReportHistoryEntryPublic] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class AdminReportListResponse(BaseModel):
    items: List[AdminReportPublicResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class AdminReportUpdateRequest(BaseModel):
    status: Optional[ReportStatus] = None
    priority: Optional[ReportPriority] = None
    assign_to_self: Optional[bool] = None
    internal_note: Optional[str] = Field(default=None, max_length=1000)
    resolution_summary: Optional[str] = Field(default=None, max_length=800)

    @field_validator("internal_note", "resolution_summary")
    @classmethod
    def clean_opt_text(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

