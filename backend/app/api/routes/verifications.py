"""Authenticated verification endpoints for tenants, owners, document uploads, and property foundation."""

from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile, status

from app.api.dependencies import get_current_user, require_role
from app.schemas.user import UserPublicResponse
from app.schemas.verification import (
    DocumentMetadataPublic,
    PropertyVerificationInitiateRequest,
    PropertyVerificationPublicResponse,
    VerificationDraftUpdateRequest,
    VerificationNotificationResponse,
    VerificationPublicResponse,
    VerificationSubmitRequest,
)
from app.services.notification_service import list_user_notifications
from app.services.verification_service import (
    delete_verification_document,
    get_authorized_document_content,
    get_my_verification,
    initiate_property_verification_foundation,
    initiate_user_verification,
    list_my_property_verifications,
    submit_verification,
    update_verification_draft,
    upload_verification_document,
)

router = APIRouter(prefix="/verifications", tags=["Verification"])


@router.post(
    "/initiate",
    response_model=VerificationPublicResponse,
    status_code=status.HTTP_200_OK,
    summary="Initiate or retrieve the current user's verification record",
)
async def initiate_verification_endpoint(
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> VerificationPublicResponse:
    return await initiate_user_verification(current_user)


@router.get(
    "/me",
    response_model=Optional[VerificationPublicResponse],
    summary="Get the authenticated user's current verification record",
)
async def get_my_verification_endpoint(
    current_user: UserPublicResponse = Depends(get_current_user),
) -> Optional[VerificationPublicResponse]:
    return await get_my_verification(current_user)


@router.get(
    "/notifications",
    response_model=List[VerificationNotificationResponse],
    summary="Get verification lifecycle notifications for the current user",
)
async def get_my_notifications_endpoint(
    current_user: UserPublicResponse = Depends(get_current_user),
) -> List[VerificationNotificationResponse]:
    return await list_user_notifications(current_user.user_id)


@router.patch(
    "/{verification_id}/draft",
    response_model=VerificationPublicResponse,
    summary="Update an editable verification draft",
)
async def update_draft_endpoint(
    verification_id: str,
    payload: VerificationDraftUpdateRequest,
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> VerificationPublicResponse:
    return await update_verification_draft(
        verification_id=verification_id,
        current_user=current_user,
        submitted_information=payload.submitted_information,
        consent_accepted=payload.consent_accepted,
    )


@router.post(
    "/{verification_id}/documents",
    response_model=DocumentMetadataPublic,
    status_code=status.HTTP_201_CREATED,
    summary="Upload supporting evidence document (PDF, JPEG, PNG)",
)
async def upload_document_endpoint(
    verification_id: str,
    document_type: str = Form(...),
    file: UploadFile = File(...),
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> DocumentMetadataPublic:
    return await upload_verification_document(
        verification_id=verification_id,
        current_user=current_user,
        document_type=document_type,
        file=file,
    )


@router.delete(
    "/{verification_id}/documents/{document_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove an uploaded document from an editable verification draft",
)
async def delete_document_endpoint(
    verification_id: str,
    document_id: str,
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> Response:
    await delete_verification_document(
        verification_id=verification_id,
        document_id=document_id,
        current_user=current_user,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/{verification_id}/documents/{document_id}/content",
    summary="Stream private verification document content when authorized",
)
async def stream_document_content_endpoint(
    verification_id: str,
    document_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> Response:
    content, mime_type, filename = await get_authorized_document_content(
        verification_id=verification_id,
        document_id=document_id,
        current_user=current_user,
    )
    return Response(
        content=content,
        media_type=mime_type,
        headers={
            "Content-Disposition": f'inline; filename="{filename}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )


@router.post(
    "/{verification_id}/submit",
    response_model=VerificationPublicResponse,
    summary="Submit or resubmit verification for reviewer evaluation",
)
async def submit_verification_endpoint(
    verification_id: str,
    payload: VerificationSubmitRequest,
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> VerificationPublicResponse:
    return await submit_verification(
        verification_id=verification_id,
        current_user=current_user,
        submitted_information=payload.submitted_information,
        consent_accepted=payload.consent_accepted,
    )


# ---------------------------------------------------------------------------
# Property Verification Foundation (Phase 4 Listing Dependency)
# ---------------------------------------------------------------------------


@router.post(
    "/property-foundation",
    response_model=PropertyVerificationPublicResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a property verification foundation record (Phase 4 listing integration)",
)
async def create_property_verification_foundation_endpoint(
    payload: PropertyVerificationInitiateRequest,
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> PropertyVerificationPublicResponse:
    return await initiate_property_verification_foundation(
        current_user=current_user,
        payload=payload,
    )


@router.get(
    "/property-foundation",
    response_model=List[PropertyVerificationPublicResponse],
    summary="List owner property verification foundation records",
)
async def list_property_verification_foundation_endpoint(
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> List[PropertyVerificationPublicResponse]:
    return await list_my_property_verifications(current_user)

