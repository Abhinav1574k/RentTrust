"""Pydantic schemas for Phase 8 Gemini AI property search and rental assistant."""

from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.property import (
    FurnishingStatus,
    PropertyType,
    PublicPropertyDiscoveryResponse,
)

ALLOWED_PROPERTY_TYPES = {
    "apartment",
    "studio",
    "townhouse",
    "villa",
    "penthouse",
    "independent_house",
}

ALLOWED_FURNISHING = {"unfurnished", "semi_furnished", "fully_furnished"}


class ExtractedSearchFilters(BaseModel):
    """Validated subset of public discovery filters supported by discover_public_properties()."""

    model_config = ConfigDict(extra="ignore")

    q: Optional[str] = Field(default=None, max_length=80)
    city: Optional[str] = Field(default=None, max_length=60)
    locality: Optional[str] = Field(default=None, max_length=80)
    property_type: Optional[PropertyType] = None
    min_rent: Optional[int] = Field(default=None, ge=0, le=10000000)
    max_rent: Optional[int] = Field(default=None, ge=0, le=10000000)
    bedrooms: Optional[int] = Field(default=None, ge=0, le=20)
    furnishing_status: Optional[FurnishingStatus] = None
    amenities: List[str] = Field(default_factory=list, max_length=8)
    available_immediately: Optional[bool] = None

    @field_validator("q", "city", "locality", mode="before")
    @classmethod
    def clean_opt_str(cls, value: object) -> Optional[str]:
        if value is None or not isinstance(value, str):
            return None
        cleaned = " ".join(value.strip().split())
        return cleaned or None

    @field_validator("property_type", mode="before")
    @classmethod
    def normalize_property_type(cls, value: object) -> Optional[str]:
        if value is None or not isinstance(value, str):
            return None
        norm = value.strip().lower().replace(" ", "_").replace("-", "_")
        aliases = {
            "flat": "apartment",
            "apt": "apartment",
            "house": "independent_house",
            "independent": "independent_house",
        }
        norm = aliases.get(norm, norm)
        return norm if norm in ALLOWED_PROPERTY_TYPES else None

    @field_validator("furnishing_status", mode="before")
    @classmethod
    def normalize_furnishing(cls, value: object) -> Optional[str]:
        if value is None or not isinstance(value, str):
            return None
        norm = value.strip().lower().replace(" ", "_").replace("-", "_")
        aliases = {
            "furnished": "fully_furnished",
            "semi": "semi_furnished",
            "semifurnished": "semi_furnished",
            "unfurnished": "unfurnished",
        }
        norm = aliases.get(norm, norm)
        return norm if norm in ALLOWED_FURNISHING else None

    @field_validator("min_rent", "max_rent", "bedrooms", mode="before")
    @classmethod
    def validate_int_bounds(cls, value: object) -> Optional[int]:
        if value is None or isinstance(value, bool):
            return None
        try:
            num = int(value)
        except (TypeError, ValueError):
            return None
        return num if num >= 0 else None

    @field_validator("amenities", mode="before")
    @classmethod
    def clean_amenities(cls, value: object) -> List[str]:
        if not isinstance(value, list):
            return []
        cleaned: List[str] = []
        seen = set()
        for item in value:
            if not isinstance(item, str):
                continue
            norm = " ".join(item.strip().split())
            if norm and len(norm) <= 40 and norm.lower() not in seen:
                seen.add(norm.lower())
                cleaned.append(norm)
        return cleaned[:8]

    @model_validator(mode="after")
    def validate_rent_order(self) -> "ExtractedSearchFilters":
        if self.min_rent is not None and self.max_rent is not None and self.min_rent > self.max_rent:
            # Drop inverted AI bounds instead of passing invalid ranges downstream
            self.min_rent = None
            self.max_rent = None
        return self

    def has_any_criteria(self) -> bool:
        return any(
            [
                self.q,
                self.city,
                self.locality,
                self.property_type,
                self.min_rent is not None,
                self.max_rent is not None,
                self.bedrooms is not None,
                self.furnishing_status,
                bool(self.amenities),
                self.available_immediately is True,
            ]
        )


class GeminiSearchExtractionSchema(BaseModel):
    """Strict schema expected from Gemini natural-language filter extraction."""

    model_config = ConfigDict(extra="ignore")

    filters: ExtractedSearchFilters = Field(default_factory=ExtractedSearchFilters)
    needs_clarification: bool = False
    clarification_question: Optional[str] = Field(default=None, max_length=320)
    search_intent_summary: Optional[str] = Field(default=None, max_length=240)

    @field_validator("clarification_question", "search_intent_summary", mode="before")
    @classmethod
    def strip_opt_text(cls, value: object) -> Optional[str]:
        if value is None or not isinstance(value, str):
            return None
        cleaned = " ".join(value.strip().split())
        return cleaned or None


class AISearchRequest(BaseModel):
    query: str = Field(..., min_length=2, max_length=300)
    page: int = Field(default=1, ge=1, le=100)
    page_size: int = Field(default=9, ge=1, le=24)
    sort_by: Literal["newest", "rent_asc", "rent_desc"] = "newest"

    @field_validator("query")
    @classmethod
    def validate_query(cls, value: str) -> str:
        cleaned = " ".join(value.strip().split())
        if len(cleaned) < 2:
            raise ValueError("Search query must be at least 2 characters.")
        return cleaned


class AISearchResponse(BaseModel):
    original_query: str
    ai_available: bool
    extracted_filters: ExtractedSearchFilters
    needs_clarification: bool = False
    clarification_question: Optional[str] = None
    summary: Optional[str] = None
    results: Optional[PublicPropertyDiscoveryResponse] = None
    fallback_reason: Optional[str] = None


class AIChatMessageInput(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=1200)

    @field_validator("content")
    @classmethod
    def strip_content(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Conversation history message cannot be blank.")
        return cleaned


class AIChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    history: List[AIChatMessageInput] = Field(default_factory=list, max_length=10)

    @field_validator("message")
    @classmethod
    def validate_message(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Message cannot be empty.")
        return cleaned


class GeminiChatPlanSchema(BaseModel):
    """Structured first-pass decision schema from Gemini for the Rental Assistant."""

    model_config = ConfigDict(extra="ignore")

    is_property_search_request: bool = False
    search_filters: ExtractedSearchFilters = Field(default_factory=ExtractedSearchFilters)
    direct_reply: str = Field(default="", max_length=2000)


class AIPropertyReference(BaseModel):
    """Safe public property reference linking directly to a real published listing."""

    property_id: str
    title: str
    locality: str
    city: str
    rent_amount: int
    bedrooms: int
    furnishing_status: str
    owner_verification_status: str
    property_verification_status: str
    detail_path: str


class AIChatResponse(BaseModel):
    reply: str
    ai_available: bool
    suggested_filters: Optional[ExtractedSearchFilters] = None
    properties: List[AIPropertyReference] = Field(default_factory=list)
    fallback_reason: Optional[str] = None

