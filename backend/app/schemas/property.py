"""Pydantic schemas for property listings, image metadata, publication rules, and verification linkage."""

from datetime import date, datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, field_validator

PropertyType = Literal[
    "apartment",
    "studio",
    "townhouse",
    "villa",
    "penthouse",
    "independent_house",
]

FurnishingStatus = Literal["unfurnished", "semi_furnished", "fully_furnished"]
AreaUnit = Literal["sq_ft", "sq_m"]

# Strictly non-discriminatory occupancy preference categories
AllowedTenantPreference = Literal[
    "any",
    "family",
    "working_professionals",
    "students",
    "bachelors",
]

ListingStatus = Literal[
    "draft",
    "pending_review",
    "published",
    "rejected",
    "inactive",
    "rented",
    "archived",
]

PublicationStatus = Literal[
    "unpublished",
    "pending_verification_or_review",
    "published",
    "blocked",
]


class CoordinatesSchema(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)


class PropertyCreateRequest(BaseModel):
    """Create a new rental property draft (owner_id is derived from JWT, never client)."""

    title: str = Field(..., min_length=5, max_length=140)
    description: str = Field(default="", max_length=2500)
    property_type: PropertyType
    rent_amount: int = Field(..., gt=0, le=10000000)
    security_deposit: int = Field(..., ge=0, le=50000000)
    maintenance_charges: Optional[int] = Field(default=None, ge=0, le=1000000)

    address: str = Field(..., min_length=5, max_length=200)
    locality: str = Field(..., min_length=2, max_length=100)
    city: str = Field(..., min_length=2, max_length=80)
    state: str = Field(..., min_length=2, max_length=80)
    postal_code: str = Field(..., min_length=4, max_length=15)
    location_coordinates: Optional[CoordinatesSchema] = None

    bedrooms: int = Field(..., ge=0, le=20)
    bathrooms: int = Field(..., ge=1, le=20)
    balconies: Optional[int] = Field(default=0, ge=0, le=10)
    area: float = Field(..., gt=50, le=100000)
    area_unit: AreaUnit = "sq_ft"
    furnishing_status: FurnishingStatus

    availability_date: Optional[date] = None
    is_available_immediately: bool = False
    amenities: List[str] = Field(default_factory=list, max_length=30)
    preferred_tenant: List[AllowedTenantPreference] = Field(default_factory=lambda: ["any"])
    pets_allowed: Optional[bool] = None

    @field_validator("title", "description", "address", "locality", "city", "state", "postal_code")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()

    @field_validator("amenities")
    @classmethod
    def clean_amenities(cls, value: List[str]) -> List[str]:
        cleaned = []
        seen = set()
        for item in value:
            norm = " ".join(item.strip().split())
            if norm and norm.lower() not in seen and len(norm) <= 40:
                seen.add(norm.lower())
                cleaned.append(norm)
        return cleaned

    @field_validator("preferred_tenant")
    @classmethod
    def normalize_preferences(cls, value: List[AllowedTenantPreference]) -> List[AllowedTenantPreference]:
        if not value:
            return ["any"]
        if "any" in value and len(value) > 1:
            return ["any"]
        return list(dict.fromkeys(value))


class PropertyUpdateRequest(BaseModel):
    """Partial update for an owner's property listing."""

    title: Optional[str] = Field(default=None, min_length=5, max_length=140)
    description: Optional[str] = Field(default=None, max_length=2500)
    property_type: Optional[PropertyType] = None
    rent_amount: Optional[int] = Field(default=None, gt=0, le=10000000)
    security_deposit: Optional[int] = Field(default=None, ge=0, le=50000000)
    maintenance_charges: Optional[int] = Field(default=None, ge=0, le=1000000)

    address: Optional[str] = Field(default=None, min_length=5, max_length=200)
    locality: Optional[str] = Field(default=None, min_length=2, max_length=100)
    city: Optional[str] = Field(default=None, min_length=2, max_length=80)
    state: Optional[str] = Field(default=None, min_length=2, max_length=80)
    postal_code: Optional[str] = Field(default=None, min_length=4, max_length=15)
    location_coordinates: Optional[CoordinatesSchema] = None

    bedrooms: Optional[int] = Field(default=None, ge=0, le=20)
    bathrooms: Optional[int] = Field(default=None, ge=1, le=20)
    balconies: Optional[int] = Field(default=None, ge=0, le=10)
    area: Optional[float] = Field(default=None, gt=50, le=100000)
    area_unit: Optional[AreaUnit] = None
    furnishing_status: Optional[FurnishingStatus] = None

    availability_date: Optional[date] = None
    is_available_immediately: Optional[bool] = None
    amenities: Optional[List[str]] = Field(default=None, max_length=30)
    preferred_tenant: Optional[List[AllowedTenantPreference]] = None
    pets_allowed: Optional[bool] = None
    listing_status: Optional[Literal["draft", "inactive", "rented"]] = None

    @field_validator("title", "description", "address", "locality", "city", "state", "postal_code")
    @classmethod
    def strip_opt(cls, value: Optional[str]) -> Optional[str]:
        return value.strip() if value is not None else None


class PropertyImagePublic(BaseModel):
    image_id: str
    property_id: str
    original_filename: str
    mime_type: str
    file_size: int
    is_primary: bool
    url: str
    uploaded_at: datetime


class PublicationEligibility(BaseModel):
    eligible: bool
    owner_verification_status: str
    property_verification_status: str
    missing_requirements: List[str]
    policy_summary: str


class PropertyPublicResponse(BaseModel):
    """Safe property response including separate owner and property verification statuses."""

    property_id: str
    owner_id: str
    title: str
    description: str
    property_type: PropertyType
    listing_type: Literal["rent"]
    rent_amount: int
    security_deposit: int
    maintenance_charges: Optional[int] = None

    address: str
    locality: str
    city: str
    state: str
    postal_code: str
    location_coordinates: Optional[CoordinatesSchema] = None

    bedrooms: int
    bathrooms: int
    balconies: Optional[int] = None
    area: float
    area_unit: AreaUnit
    furnishing_status: FurnishingStatus

    availability_date: Optional[str] = None
    is_available_immediately: bool
    amenities: List[str]
    preferred_tenant: List[AllowedTenantPreference]
    pets_allowed: Optional[bool] = None

    images: List[PropertyImagePublic]
    owner_verification_reference: Optional[str] = None
    property_verification_id: Optional[str] = None

    # Live statuses fetched from verification collections (distinct!)
    owner_verification_status: str
    property_verification_status: str

    listing_status: ListingStatus
    publication_status: PublicationStatus
    publication_eligibility: PublicationEligibility

    created_at: datetime
    updated_at: datetime


class OwnerPropertySummaryStats(BaseModel):
    total: int
    drafts: int
    published: int
    pending_review: int
    inactive_or_rented: int
    property_verified: int


class OwnerPropertyListResponse(BaseModel):
    stats: OwnerPropertySummaryStats
    items: List[PropertyPublicResponse]


class PropertyVerificationSubmitRequest(BaseModel):
    authority_basis: Literal[
        "sole_owner",
        "co_owner",
        "power_of_attorney",
        "authorized_manager",
    ] = "sole_owner"
    notes: Optional[str] = Field(default=None, max_length=500)
    consent_accepted: bool = True


# ---------------------------------------------------------------------------
# Phase 5: Public Discovery & Safe Property Detail Schemas
# ---------------------------------------------------------------------------


class PublicPropertyCardItem(BaseModel):
    """Safe public discovery card representation (no private owner or internal fields)."""

    property_id: str
    title: str
    property_type: PropertyType
    listing_type: Literal["rent"]
    rent_amount: int
    security_deposit: int
    locality: str
    city: str
    state: str
    location_coordinates: Optional[CoordinatesSchema] = None
    bedrooms: int
    bathrooms: int
    area: float
    area_unit: AreaUnit
    furnishing_status: FurnishingStatus
    availability_date: Optional[str] = None
    is_available_immediately: bool
    amenities: List[str]
    primary_image_url: Optional[str] = None
    images: List[PropertyImagePublic]
    owner_verification_status: str
    property_verification_status: str
    created_at: datetime


class PublicPropertyDiscoveryResponse(BaseModel):
    items: List[PublicPropertyCardItem]
    total: int
    page: int
    page_size: int
    total_pages: int


class PublicPropertyDetailResponse(BaseModel):
    """Safe public property detail payload (never exposes private docs, review notes, or PII)."""

    property_id: str
    title: str
    description: str
    property_type: PropertyType
    listing_type: Literal["rent"]
    rent_amount: int
    security_deposit: int
    maintenance_charges: Optional[int] = None
    locality: str
    city: str
    state: str
    postal_code: str
    location_coordinates: Optional[CoordinatesSchema] = None
    bedrooms: int
    bathrooms: int
    balconies: Optional[int] = None
    area: float
    area_unit: AreaUnit
    furnishing_status: FurnishingStatus
    availability_date: Optional[str] = None
    is_available_immediately: bool
    amenities: List[str]
    preferred_tenant: List[AllowedTenantPreference]
    pets_allowed: Optional[bool] = None
    images: List[PropertyImagePublic]
    owner_display_name: str
    owner_verification_status: str
    property_verification_status: str
    created_at: datetime
    updated_at: datetime


class PublicLocationSuggestion(BaseModel):
    city: str
    locality: str
    count: int

