"""Pydantic schemas for Phase 7 conversations, direct text messages, and read state."""

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

MAX_MESSAGE_LENGTH = 2000


class ConversationCreateRequest(BaseModel):
    """Create or retrieve the canonical conversation for a property/application relationship."""

    property_id: Optional[str] = Field(default=None, max_length=100)
    application_id: Optional[str] = Field(default=None, max_length=100)

    @field_validator("property_id", "application_id")
    @classmethod
    def clean_opt(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @model_validator(mode="after")
    def require_at_least_one_context(self) -> "ConversationCreateRequest":
        if not self.property_id and not self.application_id:
            raise ValueError("Provide property_id or application_id to start a conversation.")
        return self


class MessageCreateRequest(BaseModel):
    """Send a validated text message into an authorized conversation."""

    content: str = Field(..., min_length=1, max_length=MAX_MESSAGE_LENGTH)
    client_message_id: Optional[str] = Field(default=None, max_length=100)

    @field_validator("content")
    @classmethod
    def validate_content(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Message cannot be empty or whitespace.")
        if len(cleaned) > MAX_MESSAGE_LENGTH:
            raise ValueError(f"Message cannot exceed {MAX_MESSAGE_LENGTH} characters.")
        return cleaned

    @field_validator("client_message_id")
    @classmethod
    def clean_client_id(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class ConversationParticipantSummary(BaseModel):
    """Privacy-safe counterpart summary (never exposes email, phone, or verification docs)."""

    user_id: str
    full_name: str
    role: Literal["tenant", "owner"]
    verification_status: str


class ConversationPropertyContext(BaseModel):
    property_id: str
    title: str
    locality: str
    city: str
    rent_amount: int
    primary_image_url: Optional[str] = None
    listing_status: str


class LastMessagePreview(BaseModel):
    message_id: str
    sender_id: str
    sender_role: Literal["tenant", "owner"]
    preview: str
    created_at: datetime


class ConversationPublicResponse(BaseModel):
    conversation_id: str
    property_id: str
    application_id: Optional[str] = None
    application_status: Optional[str] = None
    conversation_status: Literal["active", "archived"]
    counterpart: ConversationParticipantSummary
    property_context: ConversationPropertyContext
    last_message: Optional[LastMessagePreview] = None
    last_message_at: Optional[datetime] = None
    unread_count: int
    counterpart_online: bool = False
    created_at: datetime
    updated_at: datetime


class ConversationListResponse(BaseModel):
    total_unread: int
    items: List[ConversationPublicResponse]


class MessagePublicResponse(BaseModel):
    message_id: str
    conversation_id: str
    sender_id: str
    receiver_id: str
    sender_role: Literal["tenant", "owner"]
    content: str
    message_type: Literal["text"]
    delivery_status: Literal["sent", "delivered", "read"]
    created_at: datetime
    read_at: Optional[datetime] = None


class MessageHistoryPageResponse(BaseModel):
    conversation_id: str
    items: List[MessagePublicResponse]
    limit: int
    has_more: bool
    next_cursor: Optional[str] = None


class ReadReceiptResponse(BaseModel):
    conversation_id: str
    marked_read_count: int
    unread_count: int
    read_at: datetime

