"""REST API routes for tenant-owner conversations, messages, and read state."""

from typing import Optional

from fastapi import APIRouter, Depends, Query, status

from app.api.dependencies import require_role
from app.schemas.messaging import (
    ConversationCreateRequest,
    ConversationListResponse,
    ConversationPublicResponse,
    MessageCreateRequest,
    MessageHistoryPageResponse,
    MessagePublicResponse,
    ReadReceiptResponse,
)
from app.schemas.user import UserPublicResponse
from app.services.messaging_service import (
    create_or_get_conversation,
    get_conversation_detail,
    get_conversation_messages,
    list_user_conversations,
    mark_conversation_read,
    send_message,
)

router = APIRouter(prefix="/conversations", tags=["Messaging"])


@router.post(
    "",
    response_model=ConversationPublicResponse,
    status_code=status.HTTP_200_OK,
    summary="Create or retrieve the canonical conversation for an eligible application/property",
)
async def create_or_get_conversation_endpoint(
    payload: ConversationCreateRequest,
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> ConversationPublicResponse:
    return await create_or_get_conversation(current_user=current_user, payload=payload)


@router.get(
    "",
    response_model=ConversationListResponse,
    summary="List inbox conversations for the authenticated tenant or owner",
)
async def list_conversations_endpoint(
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> ConversationListResponse:
    return await list_user_conversations(current_user)


@router.get(
    "/{conversation_id}",
    response_model=ConversationPublicResponse,
    summary="Retrieve a single conversation (authorized participants only)",
)
async def get_conversation_endpoint(
    conversation_id: str,
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> ConversationPublicResponse:
    return await get_conversation_detail(
        conversation_id=conversation_id,
        current_user=current_user,
    )


@router.get(
    "/{conversation_id}/messages",
    response_model=MessageHistoryPageResponse,
    summary="Retrieve cursor-paginated message history for a conversation",
)
async def list_conversation_messages_endpoint(
    conversation_id: str,
    before: Optional[str] = Query(default=None, max_length=100),
    limit: int = Query(default=30, ge=1, le=50),
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> MessageHistoryPageResponse:
    return await get_conversation_messages(
        conversation_id=conversation_id,
        current_user=current_user,
        before=before,
        limit=limit,
    )


@router.post(
    "/{conversation_id}/messages",
    response_model=MessagePublicResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Send a persistent text message into an authorized conversation",
)
async def send_message_endpoint(
    conversation_id: str,
    payload: MessageCreateRequest,
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> MessagePublicResponse:
    return await send_message(
        conversation_id=conversation_id,
        current_user=current_user,
        content=payload.content,
        client_message_id=payload.client_message_id,
    )


@router.post(
    "/{conversation_id}/read",
    response_model=ReadReceiptResponse,
    summary="Mark incoming messages in the conversation as read",
)
async def mark_conversation_read_endpoint(
    conversation_id: str,
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> ReadReceiptResponse:
    return await mark_conversation_read(
        conversation_id=conversation_id,
        current_user=current_user,
    )

