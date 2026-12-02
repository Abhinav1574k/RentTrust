"""Authenticated FastAPI WebSocket endpoint for real-time tenant-owner messaging."""

from typing import Any, Dict, Optional

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from jwt import ExpiredSignatureError, InvalidTokenError
from pydantic import ValidationError

from app.core.config import get_settings
from app.core.security import decode_access_token
from app.schemas.messaging import MessageCreateRequest
from app.schemas.user import UserPublicResponse
from app.services.auth_service import (
    get_user_by_id,
    is_token_revoked,
    is_user_session_invalidated,
)
from app.services.messaging_service import (
    get_authorized_conversation_doc,
    mark_conversation_read,
    send_message,
)
from app.services.ws_manager import ws_manager

router = APIRouter(tags=["WebSocket Messaging"])


def _extract_ws_token(websocket: WebSocket) -> Optional[str]:
    """Read JWT from HttpOnly cookie or Authorization Bearer header (never URL query params)."""
    settings = get_settings()
    cookie_token = websocket.cookies.get(settings.COOKIE_NAME)
    if cookie_token:
        return cookie_token

    auth_header = websocket.headers.get("authorization")
    if auth_header and auth_header.startswith("Bearer "):
        return auth_header.removeprefix("Bearer ").strip()

    return None


async def _authenticate_websocket(websocket: WebSocket) -> Optional[UserPublicResponse]:
    token = _extract_ws_token(websocket)
    if not token:
        return None
    try:
        payload = decode_access_token(token)
    except (ExpiredSignatureError, InvalidTokenError):
        return None

    jti = payload.get("jti")
    user_id = payload.get("sub")
    if not jti or not user_id:
        return None
    if await is_token_revoked(jti):
        return None
    if await is_user_session_invalidated(user_id, payload.get("tv")):
        return None

    user = await get_user_by_id(user_id)
    if user is None or user.account_status != "active":
        return None
    if user.role not in ("tenant", "owner"):
        return None
    return user


@router.websocket("/ws/messages")
async def messaging_websocket_endpoint(websocket: WebSocket) -> None:
    """Authenticate via JWT cookie/header and handle authorized real-time messaging events."""
    settings = get_settings()
    origin = websocket.headers.get("origin")
    if origin and settings.COOKIE_NAME in websocket.cookies:
        forwarded_proto = websocket.headers.get("x-forwarded-proto", "").split(",")[0].strip()
        req_scheme = forwarded_proto or websocket.url.scheme
        req_host = (
            websocket.headers.get("x-forwarded-host", "").split(",")[0].strip()
            or websocket.headers.get("host", "")
        )
        if not settings.is_trusted_origin(origin, scheme=req_scheme, host=req_host):
            await websocket.close(code=4403)
            return

    user = await _authenticate_websocket(websocket)
    if user is None:
        await websocket.close(code=4401)
        return

    await websocket.accept()
    ws_manager.register(websocket, user.user_id)

    try:
        await websocket.send_json(
            {
                "type": "connection:ready",
                "user_id": user.user_id,
                "role": user.role,
            }
        )

        while True:
            raw: Any = await websocket.receive_json()
            if not isinstance(raw, dict):
                await websocket.send_json(
                    {"type": "error", "code": "invalid_event", "detail": "Malformed event payload."}
                )
                continue

            event_type = raw.get("type")

            if event_type == "ping":
                await websocket.send_json({"type": "pong"})
                continue

            conversation_id = raw.get("conversation_id")
            if not isinstance(conversation_id, str) or not conversation_id.strip():
                await websocket.send_json(
                    {"type": "error", "code": "invalid_event", "detail": "Missing conversation_id."}
                )
                continue
            conversation_id = conversation_id.strip()

            if event_type == "conversation:subscribe":
                try:
                    conv_doc = await get_authorized_conversation_doc(
                        conversation_id=conversation_id,
                        current_user=user,
                    )
                except HTTPException as exc:
                    await websocket.send_json(
                        {
                            "type": "error",
                            "code": "forbidden" if exc.status_code == 403 else "not_found",
                            "conversation_id": conversation_id,
                            "detail": exc.detail,
                        }
                    )
                    continue

                ws_manager.subscribe(websocket, conversation_id)
                other_id = (
                    conv_doc["owner_id"]
                    if user.user_id == conv_doc["tenant_id"]
                    else conv_doc["tenant_id"]
                )
                await websocket.send_json(
                    {
                        "type": "conversation:subscribed",
                        "conversation_id": conversation_id,
                    }
                )
                await websocket.send_json(
                    {
                        "type": "presence:update",
                        "conversation_id": conversation_id,
                        "counterpart_online": ws_manager.is_user_online(other_id),
                    }
                )
                continue

            if event_type == "conversation:unsubscribe":
                ws_manager.unsubscribe(websocket, conversation_id)
                continue

            if event_type == "message:send":
                try:
                    msg_req = MessageCreateRequest(
                        content=raw.get("content", ""),
                        client_message_id=raw.get("client_message_id"),
                    )
                except ValidationError as exc:
                    err_msg = exc.errors()[0].get("msg", "Invalid message content.")
                    await websocket.send_json(
                        {
                            "type": "error",
                            "code": "validation_error",
                            "conversation_id": conversation_id,
                            "detail": err_msg,
                        }
                    )
                    continue

                try:
                    await send_message(
                        conversation_id=conversation_id,
                        current_user=user,
                        content=msg_req.content,
                        client_message_id=msg_req.client_message_id,
                    )
                except HTTPException as exc:
                    await websocket.send_json(
                        {
                            "type": "error",
                            "code": "rate_limited" if exc.status_code == 429 else "forbidden",
                            "conversation_id": conversation_id,
                            "detail": exc.detail,
                        }
                    )
                continue

            if event_type == "message:read":
                try:
                    await mark_conversation_read(
                        conversation_id=conversation_id,
                        current_user=user,
                    )
                except HTTPException as exc:
                    await websocket.send_json(
                        {
                            "type": "error",
                            "code": "forbidden",
                            "conversation_id": conversation_id,
                            "detail": exc.detail,
                        }
                    )
                continue

            if event_type in ("typing:start", "typing:stop"):
                try:
                    await get_authorized_conversation_doc(
                        conversation_id=conversation_id,
                        current_user=user,
                    )
                except HTTPException as exc:
                    await websocket.send_json(
                        {
                            "type": "error",
                            "code": "forbidden",
                            "conversation_id": conversation_id,
                            "detail": exc.detail,
                        }
                    )
                    continue

                if event_type == "typing:start" and not ws_manager.allow_typing_event(
                    user.user_id, conversation_id
                ):
                    continue

                await ws_manager.broadcast_to_conversation(
                    conversation_id,
                    {
                        "type": event_type,
                        "conversation_id": conversation_id,
                        "sender_role": user.role,
                    },
                    exclude_user_id=user.user_id,
                )
                continue

            await websocket.send_json(
                {
                    "type": "error",
                    "code": "unsupported_event",
                    "detail": "Unsupported WebSocket event type.",
                }
            )
    except WebSocketDisconnect:
        pass
    finally:
        ws_manager.disconnect(websocket)

