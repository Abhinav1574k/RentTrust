"""Property discovery (public), owner listing management, image serving, and verification linkage routes."""

from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, File, Form, Query, Request, Response, UploadFile, status

from app.api.dependencies import extract_token_from_request, get_current_user, require_role
from app.core.security import decode_access_token
from app.schemas.property import (
    FurnishingStatus,
    OwnerPropertyListResponse,
    PropertyCreateRequest,
    PropertyImagePublic,
    PropertyPublicResponse,
    PropertyType,
    PropertyUpdateRequest,
    PropertyVerificationSubmitRequest,
    PublicLocationSuggestion,
    PublicPropertyDetailResponse,
    PublicPropertyDiscoveryResponse,
)
from app.schemas.user import UserPublicResponse
from app.schemas.verification import DocumentMetadataPublic, PropertyVerificationPublicResponse
from app.services.auth_service import (
    get_user_by_id,
    is_token_revoked,
    is_user_session_invalidated,
)
from app.services.property_service import (
    archive_property_listing,
    create_property_listing,
    deactivate_property_listing,
    delete_property_image,
    discover_public_properties,
    get_property_for_viewer,
    get_property_verification_bundle,
    get_public_property_detail,
    list_owner_properties,
    list_public_locations,
    reactivate_property_listing,
    read_property_image_content,
    submit_property_for_publication,
    submit_property_verification_for_review,
    upload_property_image,
    upload_property_verification_evidence,
    update_property_listing,
)

router = APIRouter(prefix="/properties", tags=["Properties"])


async def _get_optional_user(request: Request) -> Optional[UserPublicResponse]:
    """Resolve authenticated active user if a valid session cookie/token is present, else None."""
    token = extract_token_from_request(request)
    if not token:
        return None
    try:
        payload = decode_access_token(token)
        jti = payload.get("jti")
        user_id = payload.get("sub")
        if not jti or not user_id or await is_token_revoked(jti):
            return None
        if await is_user_session_invalidated(user_id, payload.get("tv")):
            return None
        user = await get_user_by_id(user_id)
        if user is None or user.account_status != "active":
            return None
        return user
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Phase 5: Public Discovery & Location Endpoints (registered before /{property_id})
# ---------------------------------------------------------------------------


@router.get(
    "",
    response_model=PublicPropertyDiscoveryResponse,
    summary="Public property discovery with search, filters, sorting, and pagination",
)
async def discover_public_properties_endpoint(
    q: Optional[str] = Query(default=None, max_length=100),
    city: Optional[str] = Query(default=None, max_length=80),
    locality: Optional[str] = Query(default=None, max_length=100),
    property_type: Optional[PropertyType] = Query(default=None),
    min_rent: Optional[int] = Query(default=None, ge=0),
    max_rent: Optional[int] = Query(default=None, ge=0),
    bedrooms: Optional[int] = Query(default=None, ge=0, le=20),
    min_bedrooms: Optional[int] = Query(default=None, ge=0, le=20),
    bathrooms: Optional[int] = Query(default=None, ge=1, le=20),
    furnishing_status: Optional[FurnishingStatus] = Query(default=None),
    amenities: Optional[List[str]] = Query(default=None),
    available_immediately: Optional[bool] = Query(default=None),
    sort_by: Literal["newest", "rent_asc", "rent_desc"] = Query(default="newest"),
    page: int = Query(default=1, ge=1, le=1000),
    page_size: int = Query(default=9, ge=1, le=24),
) -> PublicPropertyDiscoveryResponse:
    return await discover_public_properties(
        q=q,
        city=city,
        locality=locality,
        property_type=property_type,
        min_rent=min_rent,
        max_rent=max_rent,
        bedrooms=bedrooms,
        min_bedrooms=min_bedrooms,
        bathrooms=bathrooms,
        furnishing_status=furnishing_status,
        amenities=amenities,
        available_immediately=available_immediately,
        sort_by=sort_by,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/locations",
    response_model=List[PublicLocationSuggestion],
    summary="Get distinct city/locality suggestions from published properties",
)
async def public_locations_endpoint() -> List[PublicLocationSuggestion]:
    return await list_public_locations()


# ---------------------------------------------------------------------------
# Phase 4: Owner Management Endpoints
# ---------------------------------------------------------------------------


@router.post(
    "",
    response_model=PropertyPublicResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new rental property draft (owner only)",
)
async def create_property_endpoint(
    payload: PropertyCreateRequest,
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> PropertyPublicResponse:
    return await create_property_listing(current_user=current_user, payload=payload)


@router.get(
    "/my",
    response_model=OwnerPropertyListResponse,
    summary="List all property listings belonging to the authenticated owner",
)
async def list_my_properties_endpoint(
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> OwnerPropertyListResponse:
    return await list_owner_properties(current_user)


@router.get(
    "/{property_id}/manage",
    response_model=PropertyPublicResponse,
    summary="Get full property details for the listing owner or authorized reviewer",
)
async def get_owner_property_manage_endpoint(
    property_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> PropertyPublicResponse:
    return await get_property_for_viewer(property_id=property_id, current_user=current_user)


@router.get(
    "/{property_id}",
    response_model=PublicPropertyDetailResponse,
    summary="Public property details for an eligible published listing",
)
async def get_public_property_detail_endpoint(
    property_id: str,
) -> PublicPropertyDetailResponse:
    return await get_public_property_detail(property_id)


@router.patch(
    "/{property_id}",
    response_model=PropertyPublicResponse,
    summary="Update an owned property listing",
)
async def update_property_endpoint(
    property_id: str,
    payload: PropertyUpdateRequest,
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> PropertyPublicResponse:
    return await update_property_listing(
        property_id=property_id,
        current_user=current_user,
        payload=payload,
    )


@router.delete(
    "/{property_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Archive an owned property listing safely",
)
async def archive_property_endpoint(
    property_id: str,
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> Response:
    await archive_property_listing(property_id=property_id, current_user=current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{property_id}/images",
    response_model=PropertyImagePublic,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a property listing photo (JPEG, PNG, WebP)",
)
async def upload_property_image_endpoint(
    property_id: str,
    file: UploadFile = File(...),
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> PropertyImagePublic:
    return await upload_property_image(
        property_id=property_id,
        current_user=current_user,
        file=file,
    )


@router.delete(
    "/{property_id}/images/{image_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remove a photo from an owned property listing",
)
async def delete_property_image_endpoint(
    property_id: str,
    image_id: str,
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> Response:
    await delete_property_image(
        property_id=property_id,
        image_id=image_id,
        current_user=current_user,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/{property_id}/images/{image_id}",
    summary="Serve a property listing photo (authorized for unpublished, public for published)",
)
async def serve_property_image_endpoint(
    property_id: str,
    image_id: str,
    request: Request,
) -> Response:
    optional_user = await _get_optional_user(request)
    content, mime_type, filename = await read_property_image_content(
        property_id=property_id,
        image_id=image_id,
        current_user=optional_user,
    )
    return Response(
        content=content,
        media_type=mime_type,
        headers={
            "Content-Disposition": f'inline; filename="{filename}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post(
    "/{property_id}/submit",
    response_model=PropertyPublicResponse,
    summary="Publish listing after server-side verification eligibility checks",
)
async def submit_property_endpoint(
    property_id: str,
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> PropertyPublicResponse:
    return await submit_property_for_publication(
        property_id=property_id,
        current_user=current_user,
    )


@router.post(
    "/{property_id}/deactivate",
    response_model=PropertyPublicResponse,
    summary="Deactivate a property listing",
)
async def deactivate_property_endpoint(
    property_id: str,
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> PropertyPublicResponse:
    return await deactivate_property_listing(
        property_id=property_id,
        current_user=current_user,
    )


@router.post(
    "/{property_id}/reactivate",
    response_model=PropertyPublicResponse,
    summary="Reactivate an inactive/rented listing if publication eligibility is satisfied",
)
async def reactivate_property_endpoint(
    property_id: str,
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> PropertyPublicResponse:
    return await reactivate_property_listing(
        property_id=property_id,
        current_user=current_user,
    )


@router.get(
    "/{property_id}/verification-status",
    summary="Get separated owner verification status, property verification record, and eligibility",
)
async def property_verification_status_endpoint(
    property_id: str,
    current_user: UserPublicResponse = Depends(get_current_user),
) -> Dict[str, Any]:
    return await get_property_verification_bundle(
        property_id=property_id,
        current_user=current_user,
    )


@router.post(
    "/{property_id}/verification/evidence",
    response_model=DocumentMetadataPublic,
    status_code=status.HTTP_201_CREATED,
    summary="Upload private evidence document for property verification",
)
async def upload_property_verification_evidence_endpoint(
    property_id: str,
    document_type: str = Form(default="property_ownership_evidence"),
    file: UploadFile = File(...),
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> DocumentMetadataPublic:
    return await upload_property_verification_evidence(
        property_id=property_id,
        current_user=current_user,
        document_type=document_type,
        file=file,
    )


@router.post(
    "/{property_id}/verification/submit",
    response_model=PropertyVerificationPublicResponse,
    summary="Submit property-specific evidence for reviewer verification",
)
async def submit_property_verification_endpoint(
    property_id: str,
    payload: PropertyVerificationSubmitRequest,
    current_user: UserPublicResponse = Depends(require_role("owner")),
) -> PropertyVerificationPublicResponse:
    return await submit_property_verification_for_review(
        property_id=property_id,
        current_user=current_user,
        payload=payload,
    )
