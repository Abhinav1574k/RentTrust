import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, Compass, MessageSquare, Search } from 'lucide-react';
import { formatISTDateTime } from '../components/ApplicationStatusBadge';
import { ConversationChatPane } from '../components/ConversationChatPane';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';
import {
  fetchConversationMessages,
  fetchConversations,
  getMessagingWebSocketUrl,
  markConversationRead,
  resolveBackendAssetUrl,
  sendConversationMessage,
} from '../services/api';

function generateClientMessageId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function ConversationsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialConversationId = searchParams.get('conversation') || '';

  const [conversations, setConversations] = useState([]);
  const [totalUnread, setTotalUnread] = useState(0);
  const [activeConvId, setActiveConvId] = useState(initialConversationId);
  const [searchTerm, setSearchTerm] = useState('');

  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState('');

  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [chatError, setChatError] = useState('');
  const [typingConvMap, setTypingConvMap] = useState({});
  const [wsStatus, setWsStatus] = useState('connecting');
  const [mobileShowChat, setMobileShowChat] = useState(Boolean(initialConversationId));

  const wsRef = useRef(null);
  const activeConvIdRef = useRef(activeConvId);
  const reconnectTimerRef = useRef(null);
  const pingTimerRef = useRef(null);
  const retryDelayRef = useRef(1000);
  const unmountedRef = useRef(false);

  activeConvIdRef.current = activeConvId;

  const loadConversationList = useCallback(async (signal) => {
    const res = await fetchConversations(signal);
    setConversations(res?.items || []);
    setTotalUnread(res?.total_unread || 0);
    if (!activeConvIdRef.current && res?.items?.length > 0) {
      setActiveConvId(res.items[0].conversation_id);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingList(true);
    setListError('');
    loadConversationList(controller.signal)
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setListError(err.message || 'Could not load inbox conversations.');
        }
      })
      .finally(() => setLoadingList(false));

    return () => controller.abort();
  }, [loadConversationList]);

  const loadMessagesForConversation = useCallback(async (convId, signal) => {
    if (!convId) {
      setMessages([]);
      setHasMoreOlder(false);
      setNextCursor(null);
      return;
    }
    setLoadingMessages(true);
    setChatError('');
    try {
      const page = await fetchConversationMessages(convId, { limit: 30 }, signal);
      setMessages(page?.items || []);
      setHasMoreOlder(Boolean(page?.has_more));
      setNextCursor(page?.next_cursor || null);
      await markConversationRead(convId).catch(() => {});
    } catch (err) {
      if (err.name !== 'AbortError') {
        setChatError(err.message || 'Unable to load conversation messages.');
      }
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    if (!activeConvId) return undefined;
    const controller = new AbortController();
    loadMessagesForConversation(activeConvId, controller.signal);

    // Subscribe via active WebSocket if connected
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'conversation:subscribe', conversation_id: activeConvId }));
    }

    return () => {
      controller.abort();
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'conversation:unsubscribe', conversation_id: activeConvId }));
      }
    };
  }, [activeConvId, loadMessagesForConversation]);

  // Persistent authenticated WebSocket lifecycle with exponential backoff reconnection
  useEffect(() => {
    unmountedRef.current = false;

    const connectWebSocket = () => {
      if (unmountedRef.current) return;
      setWsStatus('reconnecting');
      const ws = new WebSocket(getMessagingWebSocketUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) {
          ws.close();
          return;
        }
        retryDelayRef.current = 1000;
        setWsStatus('connected');

        if (activeConvIdRef.current) {
          ws.send(
            JSON.stringify({
              type: 'conversation:subscribe',
              conversation_id: activeConvIdRef.current,
            }),
          );
          // Sync any messages sent while offline/reconnecting
          loadMessagesForConversation(activeConvIdRef.current);
        }
        loadConversationList().catch(() => {});

        if (pingTimerRef.current) clearInterval(pingTimerRef.current);
        pingTimerRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 25000);
      };

      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data.type === 'message:new' && data.message) {
            const incoming = data.message;
            if (data.conversation_id === activeConvIdRef.current) {
              setMessages((prev) => {
                if (prev.some((m) => m.message_id === incoming.message_id)) return prev;
                return [...prev, incoming];
              });
              setTypingConvMap((prev) => ({ ...prev, [data.conversation_id]: false }));
              if (incoming.sender_id !== user?.user_id) {
                markConversationRead(data.conversation_id).catch(() => {});
              }
            }
          } else if (data.type === 'message:read') {
            if (data.conversation_id === activeConvIdRef.current) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.sender_id === user?.user_id && !m.read_at
                    ? { ...m, delivery_status: 'read', read_at: data.read_at }
                    : m,
                ),
              );
            }
          } else if (data.type === 'conversation:updated' && data.conversation) {
            const updatedConv = data.conversation;
            setConversations((prev) => {
              const others = prev.filter((c) => c.conversation_id !== updatedConv.conversation_id);
              const next = [updatedConv, ...others].sort(
                (a, b) => new Date(b.updated_at) - new Date(a.updated_at),
              );
              const unreadSum = next.reduce((acc, item) => acc + (item.unread_count || 0), 0);
              setTotalUnread(unreadSum);
              return next;
            });
          } else if (data.type === 'presence:update') {
            setConversations((prev) =>
              prev.map((c) =>
                c.conversation_id === data.conversation_id
                  ? { ...c, counterpart_online: Boolean(data.counterpart_online) }
                  : c,
              ),
            );
          } else if (data.type === 'typing:start') {
            setTypingConvMap((prev) => ({ ...prev, [data.conversation_id]: true }));
          } else if (data.type === 'typing:stop') {
            setTypingConvMap((prev) => ({ ...prev, [data.conversation_id]: false }));
          } else if (data.type === 'error' && data.detail) {
            setChatError(data.detail);
          }
        } catch {
          // Ignore unparseable frames
        }
      };

      ws.onclose = () => {
        if (pingTimerRef.current) clearInterval(pingTimerRef.current);
        if (unmountedRef.current) return;
        setWsStatus('reconnecting');
        const delay = retryDelayRef.current;
        retryDelayRef.current = Math.min(delay * 2, 15000);
        reconnectTimerRef.current = setTimeout(connectWebSocket, delay);
      };
    };

    connectWebSocket();

    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (pingTimerRef.current) clearInterval(pingTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [user?.user_id, loadConversationList, loadMessagesForConversation]);

  const handleSelectConversation = (convId) => {
    setActiveConvId(convId);
    setMobileShowChat(true);
    setSearchParams({ conversation: convId }, { replace: true });
  };

  const handleLoadOlder = async () => {
    if (!activeConvId || !nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await fetchConversationMessages(activeConvId, {
        before: nextCursor,
        limit: 30,
      });
      const olderItems = page?.items || [];
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.message_id));
        const uniqueOlder = olderItems.filter((m) => !existingIds.has(m.message_id));
        return [...uniqueOlder, ...prev];
      });
      setHasMoreOlder(Boolean(page?.has_more));
      setNextCursor(page?.next_cursor || null);
    } catch (err) {
      setChatError(err.message || 'Could not load older messages.');
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleSendMessage = async (content) => {
    if (!activeConvId) return;
    const clientMsgId = generateClientMessageId();
    const sent = await sendConversationMessage(activeConvId, {
      content,
      client_message_id: clientMsgId,
    });
    setMessages((prev) => {
      if (prev.some((m) => m.message_id === sent.message_id)) return prev;
      return [...prev, sent];
    });
  };

  const handleTypingChange = (isTyping) => {
    const ws = wsRef.current;
    if (!activeConvId || !ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        type: isTyping ? 'typing:start' : 'typing:stop',
        conversation_id: activeConvId,
      }),
    );
  };

  const filteredConversations = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return conversations;
    return conversations.filter(
      (c) =>
        c.counterpart.full_name.toLowerCase().includes(term) ||
        c.property_context.title.toLowerCase().includes(term) ||
        c.property_context.locality.toLowerCase().includes(term) ||
        c.property_context.city.toLowerCase().includes(term),
    );
  }, [conversations, searchTerm]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.conversation_id === activeConvId) || null,
    [conversations, activeConvId],
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-['Plus_Jakarta_Sans'] text-2xl font-bold tracking-tight text-[#1C2421] sm:text-3xl">
              Direct Messages
            </h1>
            {totalUnread > 0 && <Badge tone="gold">{totalUnread} Unread</Badge>}
          </div>
          <p className="mt-1 text-sm text-[#525D59]">
            Real-time conversations linked to your verified RentTrust properties and applications.
          </p>
        </div>

        <Link to={user?.role === 'owner' ? '/owner/applications' : '/properties'}>
          <Button variant="secondary" size="sm">
            <Compass className="h-4 w-4" />
            {user?.role === 'owner' ? 'Received Applications' : 'Explore Properties'}
          </Button>
        </Link>
      </div>

      {listError && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{listError}</span>
        </div>
      )}

      {loadingList ? (
        <Card className="p-12 text-center text-sm text-[#525D59]">
          Loading your conversations...
        </Card>
      ) : conversations.length === 0 ? (
        <Card className="p-12 text-center bg-[#FAF9F6]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E7F0EC] text-[#133A2E]">
            <MessageSquare className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-['Plus_Jakarta_Sans'] text-lg font-semibold text-[#1C2421]">
            No conversations yet
          </h2>
          <p className="mt-1.5 text-sm text-[#525D59] max-w-md mx-auto">
            {user?.role === 'tenant'
              ? 'Submit a rental application on a published property to unlock direct messaging with the verified owner.'
              : 'Conversations with applicants will appear here once started from an application.'}
          </p>
          <Link
            to={user?.role === 'owner' ? '/owner/applications' : '/properties'}
            className="mt-5 inline-block"
          >
            <Button variant="primary">
              {user?.role === 'owner' ? 'View Applications' : 'Browse Properties'}
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-12">
          {/* Conversation List Column */}
          <div
            className={`md:col-span-4 lg:col-span-4 space-y-3 ${
              mobileShowChat ? 'hidden md:block' : 'block'
            }`}
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7A8682]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by person or property..."
                className="w-full rounded-xl border border-[#D4DDD8] bg-white pl-9 pr-3 py-2.5 text-xs text-[#1C2421] focus:border-[#133A2E] focus:outline-none"
              />
            </div>

            <div className="space-y-2 max-h-[590px] overflow-y-auto pr-1">
              {filteredConversations.map((conv) => {
                const isSelected = conv.conversation_id === activeConvId;
                const imgSrc = conv.property_context.primary_image_url
                  ? resolveBackendAssetUrl(conv.property_context.primary_image_url)
                  : '/properties/prop-1.svg';

                return (
                  <button
                    key={conv.conversation_id}
                    type="button"
                    onClick={() => handleSelectConversation(conv.conversation_id)}
                    className={`w-full text-left rounded-2xl border p-3.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#133A2E] bg-[#E7F0EC]/60'
                        : 'border-[#E4E7E3] bg-white hover:bg-[#FAF9F6]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <img
                        src={imgSrc}
                        alt={conv.property_context.title}
                        className="h-11 w-11 shrink-0 rounded-xl object-cover border border-[#DCE2DC]"
                        onError={(e) => {
                          e.currentTarget.src = '/properties/prop-1.svg';
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-[#1C2421] truncate">
                            {conv.counterpart.full_name}
                          </p>
                          {conv.unread_count > 0 && (
                            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#133A2E] px-1.5 text-[10px] font-bold text-white">
                              {conv.unread_count}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-medium text-[#236B62] truncate">
                          {conv.property_context.title}
                        </p>
                        <p className="mt-1 text-xs text-[#525D59] truncate">
                          {typingConvMap[conv.conversation_id]
                            ? 'Typing...'
                            : conv.last_message?.preview || 'No messages yet — start chatting'}
                        </p>
                        <p className="mt-1 text-[10px] text-[#7A8682]">
                          {formatISTDateTime(conv.last_message_at || conv.updated_at)} IST
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Chat Pane */}
          <div
            className={`md:col-span-8 lg:col-span-8 ${
              mobileShowChat ? 'block' : 'hidden md:block'
            }`}
          >
            <ConversationChatPane
              conversation={activeConversation}
              currentUserId={user?.user_id}
              currentUserRole={user?.role}
              messages={messages}
              loadingMessages={loadingMessages}
              loadingOlder={loadingOlder}
              hasMoreOlder={hasMoreOlder}
              wsStatus={wsStatus}
              counterpartTyping={Boolean(typingConvMap[activeConvId])}
              error={chatError}
              onLoadOlder={handleLoadOlder}
              onSendMessage={handleSendMessage}
              onTypingChange={handleTypingChange}
              onBackMobile={() => setMobileShowChat(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

