"""Protected reviewer/admin verification review queue and decision endpoints."""

from typing import List, Optional

from fastapi import APIRouter, Depends, Query

from app.api.dependencies import require_reviewer
from app.schemas.user import UserPublicResponse
from app.schemas.verification import (
    AdminVerificationSummaryItem,
    PropertyVerificationPublicResponse,
    VerificationReviewDecisionRequest,
)
from app.services.verification_service import (
    apply_property_verification_review,
    apply_review_decision,
    get_verification_for_review,
    list_property_verifications_for_review,
    list_verifications_for_review,
)

router = APIRouter(prefix="/admin/verifications", tags=["Admin Verification Review"])


@router.get(
    "/properties",
    response_model=List[PropertyVerificationPublicResponse],
    summary="List property verification submissions for reviewer/admin evaluation",
)
async def list_property_review_queue(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    _: UserPublicResponse = Depends(require_reviewer),
) -> List[PropertyVerificationPublicResponse]:
    return await list_property_verifications_for_review(status_filter=status_filter)


@router.post(
    "/properties/{property_verification_id}/review",
    response_model=PropertyVerificationPublicResponse,
    summary="Apply reviewer decision to a property verification record",
)
async def review_property_verification(
    property_verification_id: str,
    payload: VerificationReviewDecisionRequest,
    reviewer: UserPublicResponse = Depends(require_reviewer),
) -> PropertyVerificationPublicResponse:
    return await apply_property_verification_review(
        property_verification_id=property_verification_id,
        reviewer=reviewer,
        decision=payload,
    )


@router.get(
    "",
    response_model=List[AdminVerificationSummaryItem],
    summary="List verification submissions for reviewer/admin evaluation",
)
async def list_review_queue(
    verification_type: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    _: UserPublicResponse = Depends(require_reviewer),
) -> List[AdminVerificationSummaryItem]:
    return await list_verifications_for_review(
        verification_type=verification_type,
        status_filter=status_filter,
    )


@router.get(
    "/{verification_id}",
    response_model=AdminVerificationSummaryItem,
    summary="Get full submission details for a specific verification record",
)
async def get_review_item(
    verification_id: str,
    _: UserPublicResponse = Depends(require_reviewer),
) -> AdminVerificationSummaryItem:
    return await get_verification_for_review(verification_id)


@router.post(
    "/{verification_id}/review",
    response_model=AdminVerificationSummaryItem,
    summary="Apply a reviewer decision (start_review, approve, reject, request_info)",
)
async def review_verification(
    verification_id: str,
    payload: VerificationReviewDecisionRequest,
    reviewer: UserPublicResponse = Depends(require_reviewer),
) -> AdminVerificationSummaryItem:
    return await apply_review_decision(
        verification_id=verification_id,
        reviewer=reviewer,
        decision=payload,
    )

