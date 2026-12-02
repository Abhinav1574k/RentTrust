"""FastAPI routes for Phase 8 Gemini AI natural-language search and rental assistant."""

from fastapi import APIRouter, Depends, Request

from app.api.dependencies import require_role
from app.schemas.ai import AIChatRequest, AIChatResponse, AISearchRequest, AISearchResponse
from app.schemas.user import UserPublicResponse
from app.services.ai_service import run_ai_assistant_chat, run_ai_property_search

router = APIRouter(prefix="/ai", tags=["AI Assistant & Search"])


@router.post(
    "/search",
    response_model=AISearchResponse,
    summary="Natural-language property search powered by Gemini filter extraction",
)
async def ai_natural_language_search_endpoint(
    payload: AISearchRequest,
    request: Request,
) -> AISearchResponse:
    client_host = request.client.host if request.client else "anonymous"
    return await run_ai_property_search(
        payload=payload,
        rate_limit_key=client_host,
    )


@router.post(
    "/chat",
    response_model=AIChatResponse,
    summary="Authenticated RentTrust AI rental assistant chat",
)
async def ai_assistant_chat_endpoint(
    payload: AIChatRequest,
    current_user: UserPublicResponse = Depends(require_role("tenant", "owner")),
) -> AIChatResponse:
    return await run_ai_assistant_chat(
        payload=payload,
        current_user=current_user,
    )

