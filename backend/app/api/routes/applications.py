"""Rental application and structured visit scheduling API routes."""

from typing import Optional

from fastapi import APIRouter, Body, Depends, Query, status

from app.api.dependencies import require_role
from app.schemas.application import (
    ApplicationCreateRequest,
    ApplicationDeclineRequest,
    ApplicationListResponse,
    ApplicationPublicResponse,
    ApplicationReviewRequest,
    ApplicationStatus,
    ApplicationWithdrawRequest,
    VisitCancelRequest,
    VisitCompleteRequest,
    VisitConfirmRequest,
    VisitProposeRequest,
)
from app.schemas.user import UserPublicResponse
from app.services.application_service import (
    cancel_visit,
    complete_visit,
    confirm_visit_slot,
    decline_application,
    get_application_detail,
    list_owner_applications,
    list_tenant_applications,
    mark_application_under_review,
    propose_visit_slots,
    submit_application,
    withdraw_application,
)

router = APIRouter(prefix="/applications", tags=["Applications & Visits"])


@router.post(
    "",
    response_model=ApplicationPublicResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a tenant rental application for a published property",
)
async def create_application_endpoint(
    payload: ApplicationCreateRequest,
    current_user: UserPublicResponse = Depends(require_role("tenant")),
) -> ApplicationPublicResponse:
    return await submit_application(current_user=current_user, payload=payload)


@router.get(
    "/my",
    response_model=ApplicationListResponse,
    summary="List rental applications submitted by the authenticated tenant",
)
async def list_my_applications_endpoint(
    status_filter: Optional[ApplicationStatus] = Query(default=None, alias="status"),
    property_id: Optional[str] = Query(default=None, max_length=100),
    current_user: UserPublicResponse = Depends(require_role("tenant")),
) -> ApplicationListResponse:
    return await list_tenant_applications(
        current_user=current_user,
        status_filter=status_filter,
        property_id=property_id,
    )


@router.get(
    "/received",
    response_model=ApplicationListResponse,
    summary="List rental applications received for the authenticated owner's properties",
)
async def list_received_applications_endpoint(
    property_id: Optional[str] = Query(default=None, max_length=100),
    status_filter: Optional[ApplicationStatus] = Query(default=None, alias="status"),
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> ApplicationListResponse:
    return await list_owner_applications(
        current_user=current_user,
        property_id=property_id,
        status_filter=status_filter,
    )


@router.get(
    "/{application_id}",
    response_model=ApplicationPublicResponse,
    summary="Retrieve details for a single application (applicant tenant or property owner only)",
)
async def get_application_detail_endpoint(
    application_id: str,
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> ApplicationPublicResponse:
    return await get_application_detail(
        application_id=application_id,
        current_user=current_user,
    )


@router.post(
    "/{application_id}/review",
    response_model=ApplicationPublicResponse,
    summary="Owner moves a submitted application into review",
)
async def review_application_endpoint(
    application_id: str,
    payload: Optional[ApplicationReviewRequest] = Body(default=None),
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> ApplicationPublicResponse:
    return await mark_application_under_review(
        application_id=application_id,
        current_user=current_user,
        review_notes=payload.review_notes if payload else None,
    )


@router.post(
    "/{application_id}/decline",
    response_model=ApplicationPublicResponse,
    summary="Owner declines an application",
)
async def decline_application_endpoint(
    application_id: str,
    payload: Optional[ApplicationDeclineRequest] = Body(default=None),
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> ApplicationPublicResponse:
    return await decline_application(
        application_id=application_id,
        current_user=current_user,
        reason=payload.reason if payload else None,
    )


@router.post(
    "/{application_id}/withdraw",
    response_model=ApplicationPublicResponse,
    summary="Tenant withdraws their active application",
)
async def withdraw_application_endpoint(
    application_id: str,
    payload: Optional[ApplicationWithdrawRequest] = Body(default=None),
    current_user: UserPublicResponse = Depends(require_role("tenant")),
) -> ApplicationPublicResponse:
    return await withdraw_application(
        application_id=application_id,
        current_user=current_user,
        reason=payload.reason if payload else None,
    )


@router.post(
    "/{application_id}/visits/propose",
    response_model=ApplicationPublicResponse,
    summary="Owner proposes 1-5 future visit slots in UTC (displayed in Asia/Kolkata)",
)
async def propose_visit_slots_endpoint(
    application_id: str,
    payload: VisitProposeRequest,
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> ApplicationPublicResponse:
    return await propose_visit_slots(
        application_id=application_id,
        current_user=current_user,
        payload=payload,
    )


@router.post(
    "/{application_id}/visits/confirm",
    response_model=ApplicationPublicResponse,
    summary="Tenant selects and confirms a proposed visit slot",
)
async def confirm_visit_slot_endpoint(
    application_id: str,
    payload: VisitConfirmRequest,
    current_user: UserPublicResponse = Depends(require_role("tenant")),
) -> ApplicationPublicResponse:
    return await confirm_visit_slot(
        application_id=application_id,
        current_user=current_user,
        slot_id=payload.slot_id,
    )


@router.post(
    "/{application_id}/visits/cancel",
    response_model=ApplicationPublicResponse,
    summary="Tenant or owner cancels a confirmed visit (or owner revokes proposed slots)",
)
async def cancel_visit_endpoint(
    application_id: str,
    payload: Optional[VisitCancelRequest] = Body(default=None),
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> ApplicationPublicResponse:
    return await cancel_visit(
        application_id=application_id,
        current_user=current_user,
        reason=payload.reason if payload else None,
    )


@router.post(
    "/{application_id}/visits/complete",
    response_model=ApplicationPublicResponse,
    summary="Owner marks a confirmed property visit as completed",
)
async def complete_visit_endpoint(
    application_id: str,
    payload: Optional[VisitCompleteRequest] = Body(default=None),
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> ApplicationPublicResponse:
    return await complete_visit(
        application_id=application_id,
        current_user=current_user,
        completion_notes=payload.completion_notes if payload else None,
    )

