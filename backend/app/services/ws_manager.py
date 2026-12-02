"""In-memory WebSocket connection manager, subscription tracking, and rate limiting."""

from collections import defaultdict, deque
import time
from typing import Any, Deque, Dict, Iterable, Set, Tuple

from fastapi import WebSocket


class MessagingConnectionManager:
    """Manage authenticated multi-device WebSocket connections and conversation subscriptions."""

    def __init__(self) -> None:
        self._user_sockets: Dict[str, Set[WebSocket]] = defaultdict(set)
        self._socket_user: Dict[WebSocket, str] = {}
        self._socket_conversations: Dict[WebSocket, Set[str]] = defaultdict(set)
        self._conversation_sockets: Dict[str, Set[WebSocket]] = defaultdict(set)

        # Sliding-window message rate limit: max 20 messages / 30 seconds per user
        self._message_timestamps: Dict[str, Deque[float]] = defaultdict(deque)
        # Typing event cooldown per (user_id, conversation_id)
        self._typing_last_sent: Dict[Tuple[str, str], float] = {}

    def register(self, websocket: WebSocket, user_id: str) -> None:
        self._user_sockets[user_id].add(websocket)
        self._socket_user[websocket] = user_id

    def disconnect(self, websocket: WebSocket) -> None:
        user_id = self._socket_user.pop(websocket, None)
        if user_id and user_id in self._user_sockets:
            self._user_sockets[user_id].discard(websocket)
            if not self._user_sockets[user_id]:
                del self._user_sockets[user_id]

        conv_ids = self._socket_conversations.pop(websocket, set())
        for cid in conv_ids:
            if cid in self._conversation_sockets:
                self._conversation_sockets[cid].discard(websocket)
                if not self._conversation_sockets[cid]:
                    del self._conversation_sockets[cid]

    def subscribe(self, websocket: WebSocket, conversation_id: str) -> None:
        self._socket_conversations[websocket].add(conversation_id)
        self._conversation_sockets[conversation_id].add(websocket)

    def unsubscribe(self, websocket: WebSocket, conversation_id: str) -> None:
        if websocket in self._socket_conversations:
            self._socket_conversations[websocket].discard(conversation_id)
        if conversation_id in self._conversation_sockets:
            self._conversation_sockets[conversation_id].discard(websocket)
            if not self._conversation_sockets[conversation_id]:
                del self._conversation_sockets[conversation_id]

    def is_user_online(self, user_id: str) -> bool:
        return bool(self._user_sockets.get(user_id))

    def is_user_viewing_conversation(self, user_id: str, conversation_id: str) -> bool:
        sockets = self._user_sockets.get(user_id)
        if not sockets:
            return False
        return any(conversation_id in self._socket_conversations.get(ws, ()) for ws in sockets)

    def check_message_rate_limit(self, user_id: str, max_count: int = 20, window_seconds: float = 30.0) -> bool:
        """Return True if user is within allowed message rate, False if throttled."""
        now = time.monotonic()
        bucket = self._message_timestamps[user_id]
        cutoff = now - window_seconds
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= max_count:
            return False
        bucket.append(now)
        return True

    def allow_typing_event(self, user_id: str, conversation_id: str, cooldown_seconds: float = 1.5) -> bool:
        """Throttle repeated typing:start frames per user and conversation."""
        now = time.monotonic()
        key = (user_id, conversation_id)
        last = self._typing_last_sent.get(key, 0.0)
        if now - last < cooldown_seconds:
            return False
        self._typing_last_sent[key] = now
        return True

    async def _send_safe(self, websocket: WebSocket, payload: Dict[str, Any]) -> bool:
        try:
            await websocket.send_json(payload)
            return True
        except Exception:
            self.disconnect(websocket)
            return False

    async def send_to_user(self, user_id: str, payload: Dict[str, Any]) -> None:
        sockets = list(self._user_sockets.get(user_id, ()))
        for ws in sockets:
            await self._send_safe(ws, payload)

    async def send_to_users(self, user_ids: Iterable[str], payload: Dict[str, Any]) -> None:
        seen: Set[WebSocket] = set()
        for uid in user_ids:
            for ws in list(self._user_sockets.get(uid, ())):
                if ws not in seen:
                    seen.add(ws)
                    await self._send_safe(ws, payload)

    async def broadcast_to_conversation(
        self,
        conversation_id: str,
        payload: Dict[str, Any],
        *,
        exclude_user_id: str = "",
        exclude_websocket: WebSocket | None = None,
    ) -> None:
        sockets = list(self._conversation_sockets.get(conversation_id, ()))
        for ws in sockets:
            if exclude_websocket is not None and ws is exclude_websocket:
                continue
            if exclude_user_id and self._socket_user.get(ws) == exclude_user_id:
                continue
            await self._send_safe(ws, payload)


ws_manager = MessagingConnectionManager()

