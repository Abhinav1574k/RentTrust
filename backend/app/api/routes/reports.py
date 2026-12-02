"""Authenticated user reporting and complaint endpoints (strictly reporter-isolated)."""

from fastapi import APIRouter, Depends, status

from app.api.dependencies import require_role
from app.schemas.report import (
    ReportCreateRequest,
    UserReportListResponse,
    UserReportPublicResponse,
)
from app.schemas.user import UserPublicResponse
from app.services.report_service import (
    get_my_report_detail,
    list_my_reports,
    submit_user_report,
)

router = APIRouter(prefix="/reports", tags=["Reports & Complaints"])


@router.post(
    "",
    response_model=UserReportPublicResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a platform, property, user, or messaging report",
)
async def submit_report_endpoint(
    payload: ReportCreateRequest,
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> UserReportPublicResponse:
    return await submit_user_report(current_user=current_user, payload=payload)


@router.get(
    "/my",
    response_model=UserReportListResponse,
    summary="List reports submitted by the authenticated user",
)
async def list_my_reports_endpoint(
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> UserReportListResponse:
    return await list_my_reports(current_user)


@router.get(
    "/{report_id}",
    response_model=UserReportPublicResponse,
    summary="View one report submitted by the authenticated user (no internal admin notes)",
)
async def get_my_report_endpoint(
    report_id: str,
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> UserReportPublicResponse:
    return await get_my_report_detail(report_id=report_id, current_user=current_user)

